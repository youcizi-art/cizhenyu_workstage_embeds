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
] as const;

export type WorkbenchEmbedId = (typeof WORKBENCH_EMBEDS)[number]['id'];
