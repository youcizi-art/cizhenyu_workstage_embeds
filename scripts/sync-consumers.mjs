#!/usr/bin/env node
/**
 * 一键将已推送到 GitHub 的最新版 @cizhenyu/workbench-embeds 同步更新到下游消费仓库并重建产物。
 *
 * 用法：
 *   node scripts/sync-consumers.mjs                  # 同步全部已存在的下游仓库
 *   node scripts/sync-consumers.mjs --only=webdesign # 仅同步指定仓库
 *   node scripts/sync-consumers.mjs --dry-run        # 仅预览将执行的命令
 *
 * 可选：在 scripts/consumers.local.json 中覆盖或追加本机新插件仓库（如 sem / seo / video 等）：
 *   [{ "id": "sem", "installDir": "F:/cizhenyu/scripts/sem/ui", "buildDir": "F:/cizhenyu/scripts/sem", "buildCmd": ["npm", "run", "ui:build"] }]
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const PKG_NAME = '@cizhenyu/workbench-embeds';

const DEFAULT_CONSUMERS = [
  {
    id: 'deploy',
    installDir: 'D:/ycz_me/cizhenyu/cizhenyu_deploy',
    buildDir: 'D:/ycz_me/cizhenyu/cizhenyu_deploy',
    buildCmd: ['npm', 'run', 'build'],
  },
  {
    id: 'webdesign',
    installDir: resolve(ROOT, '../../scripts/webdesign/ui'),
    buildDir: resolve(ROOT, '../../scripts/webdesign'),
    buildCmd: ['npm', 'run', 'ui:build'],
  },
];

function loadConsumers() {
  const localFile = join(__dirname, 'consumers.local.json');
  if (!existsSync(localFile)) return DEFAULT_CONSUMERS;
  try {
    const parsed = JSON.parse(readFileSync(localFile, 'utf8'));
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch (err) {
    console.error(`[sync-consumers] 解析 ${localFile} 失败:`, err.message);
  }
  return DEFAULT_CONSUMERS;
}

function runCmd(cmd, args, cwd, dryRun) {
  const printable = `${cmd} ${args.join(' ')}`;
  console.log(`  $ (${cwd}) ${printable}`);
  if (dryRun) return true;
  const isWin = process.platform === 'win32';
  const res = spawnSync(isWin && cmd === 'npm' ? 'npm.cmd' : cmd, args, {
    cwd,
    stdio: 'inherit',
    shell: isWin,
  });
  return res.status === 0;
}

const argv = process.argv.slice(2);
const dryRun = argv.includes('--dry-run');
const onlyArg = argv.find((a) => a.startsWith('--only='));
const onlySet = onlyArg
  ? new Set(
      onlyArg
        .slice('--only='.length)
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    )
  : null;

const consumers = loadConsumers().filter((c) => !onlySet || onlySet.has(c.id));
if (consumers.length === 0) {
  console.log('[sync-consumers] 未匹配到任何下游仓库。');
  process.exit(0);
}

let failed = 0;
for (const c of consumers) {
  console.log(`\n=== 同步下游仓库: ${c.id} ===`);
  if (!existsSync(c.installDir)) {
    console.log(`  [跳过] 目录不存在: ${c.installDir}`);
    continue;
  }
  const okUpdate = runCmd(
    'npm',
    ['update', PKG_NAME, '--no-audit', '--no-fund'],
    c.installDir,
    dryRun,
  );
  if (!okUpdate) {
    console.error(`  [失败] ${c.id} 更新 ${PKG_NAME} 失败`);
    failed += 1;
    continue;
  }
  if (Array.isArray(c.buildCmd) && c.buildCmd.length > 0) {
    const [bCmd, ...bArgs] = c.buildCmd;
    const okBuild = runCmd(bCmd, bArgs, c.buildDir || c.installDir, dryRun);
    if (!okBuild) {
      console.error(`  [失败] ${c.id} 构建失败`);
      failed += 1;
      continue;
    }
  }
  console.log(`  [完成] ${c.id} 已同步最新 ${PKG_NAME} 并通过构建校验。`);
}

if (failed > 0) {
  console.error(`\n[sync-consumers] 共 ${failed} 个仓库同步失败。`);
  process.exit(1);
}
console.log('\n[sync-consumers] 全部下游仓库同步完成！');
