# @cizhenyu/workbench-embeds

磁帧鱼平台工作台共享组件包（GitHub：`https://github.com/youcizi-art/cizhenyu_workstage_embeds.git`）。

## 包含模块

| 子路径导出 | 说明 |
| :--- | :--- |
| `@cizhenyu/workbench-embeds` | 轻量核心：`AuthStatusBar`、`ProjectSwitcher`、`WorkbenchChrome`、`createProjectSession`、`model-policy` 与 `agent-chat` 类型 |
| `@cizhenyu/workbench-embeds/agent-chat` | 完整通用 CLI Agent 会话套件：`AgentChatWorkspace`、`AgentSessionSidebar`、`AgentChatTimeline`、`AgentChatComposer`、`AgentChatMarkdown` |
| `@cizhenyu/workbench-embeds/agent-checkpoint` | **Node 专用**工作区文件快照：`createWorkspaceCheckpoint` / `restoreWorkspaceCheckpoint` / `getWorkspaceCheckpointDiff`（不依赖用户 Git；勿进浏览器 bundle） |
| `@cizhenyu/workbench-embeds/model-policy` | 平台工具模型准入契约：`MODEL_POLICY_PRESETS`、`normalizeToolModelPolicy`、`evaluateModelForPolicy`、`filterModelsByPolicy` |
| `@cizhenyu/workbench-embeds/auth.css` 等 | `auth.css` / `project.css` / `chrome.css` |

## 原则

- 运营项目是硬上下文：切换项目 = Guard → Commit → Invalidate → Load → Bind
- 禁止 iframe Deploy；鉴权开窗经桥代理到 Deploy 原生 WebView / 主窗弹窗
- embeds 不直连 bridge token；由宿主工具注入 `WorkbenchHost` 或回调 props
- 本包**不安装 React 运行时**，宿主工作台必须提供唯一一份 `react` / `react-dom`

## 安装方式

### 1. 独立工具仓库（推荐：从 GitHub 安装）

在工具前端 `ui/package.json` 中添加：

```json
{
  "dependencies": {
    "@cizhenyu/workbench-embeds": "github:youcizi-art/cizhenyu_workstage_embeds#master"
  }
}
```

> 若使用 `@cizhenyu/workbench-embeds/agent-chat`，宿主 `ui/package.json` 需安装以下 peer 依赖：`antd`、`@ant-design/x`、`lucide-react`、`react-markdown`、`remark-gfm`、`rehype-sanitize`、`react-resizable-panels`。

### 2. 本机联调（同盘源码直连）

```json
{
  "dependencies": {
    "@cizhenyu/workbench-embeds": "file:../../../workstage/embeds"
  }
}
```

## Vite 接入示例（必配 `dedupe` 与 `alias` 防止双 React 实例）

```ts
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const root = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // 强制所有包共享宿主唯一一份 react / react-dom，防止 useState 空 dispatcher
    // 本地使用 file: 软链联调时，preserveSymlinks 确保从宿主 node_modules 解析 peer 依赖
    preserveSymlinks: true,
    dedupe: ['react', 'react-dom'],
    alias: {
      react: path.resolve(root, 'node_modules/react'),
      'react-dom': path.resolve(root, 'node_modules/react-dom'),
    },
  },
});
```

> 若宿主使用 Tailwind CSS v4，请确保全局 CSS 中包含 `@source "../node_modules/@cizhenyu/workbench-embeds/src";`（或指向本地路径），以便扫描共享组件里的 Tailwind 类名。

## 使用示例

### 1. 接入通用 CLI Agent 会话工作台（SEM / SEO / GEO / 视频生成 / WebDesign）

```tsx
import {
  AgentChatWorkspace,
  DEFAULT_SLASH_COMMANDS,
  type AgentSlashCommand,
} from '@cizhenyu/workbench-embeds/agent-chat';

const CUSTOM_COMMANDS: AgentSlashCommand[] = [
  ...DEFAULT_SLASH_COMMANDS,
  {
    command: '/audit',
    label: '全量诊断',
    description: '执行本工具业务体检并修复',
    promptTemplate: '请运行当前项目体检并修复所有不达标项。',
  },
];

<AgentChatWorkspace
  sessions={sessions}
  activeSessionId={activeSessionId}
  messages={messages}
  live={live}
  promptValue={prompt}
  attachments={attachments}
  uploadingAttachment={uploading}
  queuedMessages={queuedMessages}
  slashCommands={CUSTOM_COMMANDS}
  rightPaneOpen={true}
  rightPane={<YourPluginPreviewOrReportPane />}
  onSelectSession={handleSelect}
  onStartNewChat={handleNewChat}
  onDeleteSession={handleDelete}
  onRenameSession={handleRename}
  onPromptChange={setPrompt}
  onSubmitPrompt={handleSubmit}
  onSteerNow={handleSteerNow}
  onRemoveQueued={handleRemoveQueued}
  onCancelTurn={handleCancel}
  onUploadAttachment={handleUpload}
  onRemoveAttachment={handleRemoveAttachment}
  onSearchWorkspaceFiles={handleSearchFiles}
/>;
```

### 2. 使用工具模型准入过滤器（Deploy 统一工具条 / 工具自检）

```ts
import { filterModelsByPolicy } from '@cizhenyu/workbench-embeds/model-policy';

const { recommended, compatible, incompatible } = filterModelsByPolicy(
  configuredModels,
  toolManifest.workbench?.modelPolicy,
);
```

## 发布到下游（webdesign / Deploy 等）

embeds 推送到 GitHub 后，下游 `package-lock.json` **不会**自动更新。请用根目录脚本一键完成：

1. 双击 [`publish.bat`](./publish.bat)，或在本目录执行 `.\scripts\publish-and-sync.ps1`
2. 步骤按需执行：embeds 无改动则跳过提交/push，直接 `sync:consumers`；下游 lock 无变更则跳过 push
3. 用户再在 Deploy 里对工具点「更新」

可选参数：`-Message "…"`、`-DryRun`、`-SkipConsumerPush`、`-Yes`（少确认，适合你已看过 diff）。  
仅同步不推下游：`npm run sync:consumers`。新工具可写 `scripts/consumers.local.json`。

## 已登记组件

见 `src/registry.ts`。
