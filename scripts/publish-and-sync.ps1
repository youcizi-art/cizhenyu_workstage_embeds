#Requires -Version 5.1
<#
.SYNOPSIS
  embeds 一键发布：提交并 push 本仓 → sync:consumers → 下游工具仓仅提交 lock 相关文件并 push。

.DESCRIPTION
  解决「embeds 已推、忘记刷 webdesign 等 package-lock」导致 Deploy 更新时 ui:build 失败。

  用法（也可双击根目录 publish.bat）：
    .\scripts\publish-and-sync.ps1
    .\scripts\publish-and-sync.ps1 -Message "fix: agent chat exports"
    .\scripts\publish-and-sync.ps1 -DryRun
    .\scripts\publish-and-sync.ps1 -SkipConsumerPush
#>
param(
  [string]$Message = '',
  [switch]$DryRun,
  [switch]$SkipConsumerPush,
  [switch]$Yes
)

$ErrorActionPreference = 'Stop'
$EmbedsRoot = Resolve-Path (Join-Path $PSScriptRoot '..')
Set-Location $EmbedsRoot

function Write-Step([string]$Text) {
  Write-Host ""
  Write-Host "=== $Text ===" -ForegroundColor Cyan
}

function Invoke-Native([string]$File, [string[]]$ArgList, [string]$Cwd) {
  $printable = "$File $($ArgList -join ' ')"
  Write-Host "  `$ ($Cwd) $printable" -ForegroundColor DarkGray
  if ($DryRun) { return $true }
  # 勿用 Start-Process -ArgumentList：带空格的 -m 提交说明会被拆成多个 pathspec
  $prevEa = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  $prevDir = Get-Location
  try {
    Set-Location -LiteralPath $Cwd
    & $File @ArgList
    return ($LASTEXITCODE -eq 0)
  } finally {
    Set-Location -LiteralPath $prevDir
    $ErrorActionPreference = $prevEa
  }
}

function Get-GitOutput([string]$Cwd, [string[]]$GitArgs) {
  $prev = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    $out = & git -C $Cwd @GitArgs 2>&1
    $code = $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $prev
  }
  # 勿对全文 Trim()：git porcelain 行首空格有意义（如 " M path"）
  $text = (($out | ForEach-Object { "$_" }) -join "`n").TrimEnd()
  return [pscustomobject]@{
    Code = $code
    Text = $text
  }
}

function Test-GitRepo([string]$Cwd) {
  $r = Get-GitOutput $Cwd @('rev-parse', '--is-inside-work-tree')
  return ($r.Code -eq 0 -and $r.Text -eq 'true')
}

function Get-GitRoot([string]$Cwd) {
  $r = Get-GitOutput $Cwd @('rev-parse', '--show-toplevel')
  if ($r.Code -ne 0 -or [string]::IsNullOrWhiteSpace($r.Text)) {
    throw "不是 git 仓库: $Cwd"
  }
  return $r.Text
}

function Get-DefaultBranch([string]$Cwd) {
  $r = Get-GitOutput $Cwd @('branch', '--show-current')
  if ($r.Code -eq 0 -and -not [string]::IsNullOrWhiteSpace($r.Text)) {
    return $r.Text
  }
  return 'master'
}

function Get-DirtyPaths([string]$Cwd) {
  $r = Get-GitOutput $Cwd @('status', '--porcelain')
  if ($r.Code -ne 0) { throw "git status 失败: $Cwd`n$($r.Text)" }
  if ([string]::IsNullOrWhiteSpace($r.Text)) { return @() }
  # 普通 porcelain：前两列 XY + 空格，再跟路径（去掉 CR，避免 Substring 错位）
  return @(
    $r.Text -split "`n" |
      ForEach-Object { $_.TrimEnd("`r") } |
      Where-Object { $_ -and $_.Length -ge 4 } |
      ForEach-Object {
        $path = $_.Substring(3).Trim()
        if ($path.StartsWith('"') -and $path.EndsWith('"')) {
          $path = $path.Substring(1, $path.Length - 2)
        }
        $path
      } |
      Where-Object { $_ }
  )
}

function Confirm-OrYes([string]$Prompt) {
  if ($Yes -or $DryRun) { return $true }
  $ans = Read-Host "$Prompt [Y/n]"
  if ([string]::IsNullOrWhiteSpace($ans)) { return $true }
  return ($ans -match '^[Yy]')
}

# 与 sync-consumers.mjs 对齐；autoGitPush=true 的仓在 sync 后只提交 lock 相关路径并 push
$DefaultConsumers = @(
  @{
    id            = 'deploy'
    installDir    = 'D:/ycz_me/cizhenyu/cizhenyu_deploy'
    autoGitPush   = $true
    commitPaths   = @('package-lock.json', 'package.json')
  },
  @{
    id            = 'webdesign'
    installDir    = [System.IO.Path]::GetFullPath((Join-Path $EmbedsRoot '..\..\scripts\webdesign\ui'))
    autoGitPush   = $true
    commitPaths   = @('ui/package-lock.json', 'ui/package.json')
  }
)

function Get-Consumers {
  $localFile = Join-Path $PSScriptRoot 'consumers.local.json'
  if (Test-Path $localFile) {
    try {
      $parsed = Get-Content $localFile -Raw -Encoding UTF8 | ConvertFrom-Json
      if ($parsed -is [System.Array] -and $parsed.Count -gt 0) {
        return @(
          $parsed | ForEach-Object {
            [pscustomobject]@{
              id          = $_.id
              installDir  = $_.installDir
              autoGitPush = if ($null -ne $_.autoGitPush) { [bool]$_.autoGitPush } else { $true }
              commitPaths = if ($_.commitPaths) { @($_.commitPaths) } else { @('package-lock.json', 'package.json') }
            }
          }
        )
      }
    } catch {
      Write-Host "[warn] 解析 consumers.local.json 失败，改用默认列表: $($_.Exception.Message)" -ForegroundColor Yellow
    }
  }
  return @(
    $DefaultConsumers | ForEach-Object {
      [pscustomobject]@{
        id          = $_.id
        installDir  = $_.installDir
        autoGitPush = $_.autoGitPush
        commitPaths = $_.commitPaths
      }
    }
  )
}

Write-Host "embeds 发布同步  ($EmbedsRoot)" -ForegroundColor Green
Write-Host "步骤按需执行：无 embeds 改动则跳过提交/push，直接 sync；下游 lock 无变更则跳过 push。" -ForegroundColor DarkGray
if ($DryRun) { Write-Host "[DryRun] 只打印命令，不改动 git / npm" -ForegroundColor Yellow }

if (-not (Test-GitRepo $EmbedsRoot)) {
  throw "embeds 根目录不是 git 仓库: $EmbedsRoot"
}

$branch = Get-DefaultBranch $EmbedsRoot
$dirty = @(Get-DirtyPaths $EmbedsRoot)
$ahead = Get-GitOutput $EmbedsRoot @('rev-list', '--count', "origin/$branch..HEAD")
$aheadCount = 0
if ($ahead.Code -eq 0 -and $ahead.Text -match '^\d+$') {
  $aheadCount = [int]$ahead.Text
} elseif ($ahead.Code -ne 0) {
  # 尚无 origin/<branch> 跟踪时，本地有提交也视为需要 push
  $hasCommit = Get-GitOutput $EmbedsRoot @('rev-parse', '--verify', 'HEAD')
  if ($hasCommit.Code -eq 0) { $aheadCount = 1 }
}

$needEmbedsCommit = ($dirty.Count -gt 0)
$needEmbedsPush = ($aheadCount -gt 0) -or $needEmbedsCommit

# ----- A) embeds: 仅在有本地改动或未推送时执行 -----
if (-not $needEmbedsCommit -and -not $needEmbedsPush) {
  Write-Host ""
  Write-Host "=== 跳过：embeds 提交/push（工作区干净且已与 origin/$branch 同步）===" -ForegroundColor DarkGray
} else {
  Write-Step 'embeds 提交并 push'
  if ($needEmbedsCommit) {
    Write-Host ("  待提交文件 ({0}):" -f $dirty.Count)
    $dirty | Select-Object -First 20 | ForEach-Object { Write-Host "    $_" }
    if ($dirty.Count -gt 20) { Write-Host "    ..." }

    if (-not $Message) {
      if ($Yes) {
        $Message = "chore: publish workbench-embeds $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
      } else {
        $Message = Read-Host '提交说明（直接回车用默认 chore 文案）'
        if ([string]::IsNullOrWhiteSpace($Message)) {
          $Message = "chore: publish workbench-embeds $(Get-Date -Format 'yyyy-MM-dd HH:mm')"
        }
      }
    }

    if (-not (Confirm-OrYes "确认 git add + commit embeds？")) {
      throw '已取消（embeds 未提交）。'
    }

    if (-not (Invoke-Native 'git' @('add', '-A') $EmbedsRoot)) { throw 'git add 失败' }
    if (-not (Invoke-Native 'git' @('commit', '-m', $Message) $EmbedsRoot)) { throw 'git commit 失败' }
    $needEmbedsPush = $true
  }

  if ($needEmbedsPush) {
    if (-not (Confirm-OrYes "确认 push embeds → origin/$branch？")) {
      throw '已取消（embeds 未 push）。下游 npm update 需要 GitHub 上已有新 commit。'
    }
    if (-not (Invoke-Native 'git' @('push', '-u', 'origin', $branch) $EmbedsRoot)) {
      throw 'git push embeds 失败'
    }
    Write-Host '  embeds 已 push。' -ForegroundColor Green
  }
}

# ----- B) sync consumers（始终执行；不依赖上一步是否跑过）-----
Write-Step 'npm run sync:consumers'
$npmCmd = if (Get-Command npm.cmd -ErrorAction SilentlyContinue) { 'npm.cmd' } else { 'npm' }
if (-not (Invoke-Native $npmCmd @('run', 'sync:consumers') $EmbedsRoot)) {
  throw 'sync:consumers 失败（请先看上方 npm/tsc 报错）。'
}

# ----- C) consumer lock：仅有变更的仓才 commit/push -----
if ($SkipConsumerPush) {
  Write-Host ""
  Write-Host '=== 跳过：下游 lock push（-SkipConsumerPush）===' -ForegroundColor DarkGray
} else {
  $consumers = Get-Consumers
  $pending = @()
  foreach ($c in $consumers) {
    if (-not $c.autoGitPush) { continue }
    if ([string]::IsNullOrWhiteSpace($c.installDir) -or -not (Test-Path $c.installDir)) { continue }
    if (-not (Test-GitRepo $c.installDir)) { continue }

    $gitRoot = Get-GitRoot $c.installDir
    $cBranch = Get-DefaultBranch $gitRoot
    $toAdd = @()
    foreach ($rel in @($c.commitPaths)) {
      $full = Join-Path $gitRoot $rel
      if (-not (Test-Path $full)) { continue }
      $st = Get-GitOutput $gitRoot @('status', '--porcelain', '--', $rel)
      # status --porcelain 单路径时同样可能以空格开头，勿 Trim 全文
      if (-not [string]::IsNullOrWhiteSpace($st.Text.TrimEnd())) {
        $toAdd += $rel
      }
    }
    if ($toAdd.Count -eq 0) { continue }
    $pending += [pscustomobject]@{
      id       = $c.id
      gitRoot  = $gitRoot
      branch   = $cBranch
      toAdd    = $toAdd
    }
  }

  if ($pending.Count -eq 0) {
    Write-Host ""
    Write-Host '=== 跳过：下游 lock 提交/push（无 package-lock 变更）===' -ForegroundColor DarkGray
  } else {
    Write-Step '下游工具仓提交 lock 并 push'
    foreach ($p in $pending) {
      Write-Host "  [$($p.id)] 将提交: $($p.toAdd -join ', ')"
      if (-not (Confirm-OrYes "确认 commit+push $($p.id) → origin/$($p.branch)？")) {
        Write-Host "  [$($p.id)] 已跳过 push（请稍后手动提交 lock）。" -ForegroundColor Yellow
        continue
      }

      $addArgs = @('add') + @($p.toAdd)
      if (-not (Invoke-Native 'git' $addArgs $p.gitRoot)) {
        Write-Host "  [$($p.id)] git add 失败" -ForegroundColor Red
        continue
      }
      $msg = "chore: bump @cizhenyu/workbench-embeds lock"
      if (-not (Invoke-Native 'git' @('commit', '-m', $msg) $p.gitRoot)) {
        Write-Host "  [$($p.id)] git commit 失败" -ForegroundColor Red
        continue
      }
      if (-not (Invoke-Native 'git' @('push', '-u', 'origin', $p.branch) $p.gitRoot)) {
        Write-Host "  [$($p.id)] git push 失败" -ForegroundColor Red
        continue
      }
      Write-Host "  [$($p.id)] 已 push。" -ForegroundColor Green
    }
  }
}

Write-Host ""
Write-Host '全部完成。用户可在 Deploy 中「更新」对应工具。' -ForegroundColor Green
if (-not $Yes -and -not $DryRun) {
  Write-Host '按任意键关闭…'
  try { [void][System.Console]::ReadKey($true) } catch { Read-Host '按 Enter 关闭' }
}
