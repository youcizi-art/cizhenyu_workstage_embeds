# @cizhenyu/workbench-embeds

工作台可嵌入组件包。Deploy 能力桥提供状态与开窗动作；本包提供 UI + **项目硬上下文契约**。

## 原则

- 运营项目是硬上下文：切换项目 = Guard → Commit → Invalidate → Load → Bind
- 禁止 iframe Deploy；鉴权开窗经桥代理到 Deploy 原生 WebView / 主窗弹窗
- embeds 不直连 bridge token；由工具注入 `WorkbenchHost`

## 接入

宿主工作台必须自带 **唯一一份** `react` / `react-dom`（本包不安装 React 运行时，避免双实例导致 `useState` 空 dispatcher）。Vite 请 `dedupe: ['react','react-dom']` 并 alias 到宿主 `node_modules`。

```ts
import {
  AuthStatusBar,
  ProjectSwitcher,
  createProjectSession,
  WorkbenchChrome,
} from '@cizhenyu/workbench-embeds';
import '@cizhenyu/workbench-embeds/auth.css';
import '@cizhenyu/workbench-embeds/project.css';
```

`WorkbenchHost.loadProjectSession(projectId)` 必须全量重载该项目的目录/工件/本工具库态。


## 已登记组件

见 `src/registry.ts`。
