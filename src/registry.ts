/**
 * 已发布的工作台 Embeds 登记表。后续新增组件只在此增项。
 */
export const WORKBENCH_EMBEDS = [
  {
    id: 'auth-status',
    name: 'AuthStatusBar',
    description: 'CMS / CRM / CF 鉴权状态，点击开窗或授权弹窗',
  },
  {
    id: 'project-switcher',
    name: 'ProjectSwitcher',
    description: '运营项目硬上下文切换（五步：Guard→Commit→Invalidate→Load→Bind）',
  },
  {
    id: 'workbench-chrome',
    name: 'WorkbenchChrome',
    description: '顶栏组合：AuthStatusBar + 可选 ProjectSwitcher',
  },
  {
    id: 'agent-chat-workspace',
    name: 'AgentChatWorkspace',
    description: '通用 CLI Agent（DSH / OpenCode）多会话协作工作台：流式正文、可展开工具链、排队/插话、截图粘贴、@文件与 Checkpoint Diff',
  },
  {
    id: 'model-policy',
    name: 'ModelPolicy',
    description: '工具模型准入契约与能力画像过滤器（配合 cizhenyu.tool.json 的 workbench.modelPolicy）',
  },
  {
    id: 'agent-checkpoint',
    name: 'AgentCheckpoint',
    description:
      'Node 专用工作区文件快照（create/restore/diff；不依赖用户 Git；经 ./agent-checkpoint 子路径导出，勿进浏览器 bundle）',
  },
] as const;

export type WorkbenchEmbedId = (typeof WORKBENCH_EMBEDS)[number]['id'];
