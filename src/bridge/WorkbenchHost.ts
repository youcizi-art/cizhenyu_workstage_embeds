import type {
  BridgeContext,
  ProjectSessionSnapshot,
  ProjectSummary,
} from './types';

/**
 * 工作台宿主必须实现的接口（工具 server 代理 Deploy 桥）。
 * embeds 不持有 bridge token。
 */
export type WorkbenchHost = {
  listProjects(): Promise<ProjectSummary[]>;
  getContext(projectId?: string): Promise<BridgeContext>;

  openCms(opts?: { origin?: string }): Promise<void>;
  openCrm(opts?: { origin?: string; loginUrl?: string }): Promise<void>;
  openCfAuth(reason?: string): Promise<void>;

  /**
   * 切换项目后的全量加载：目录元数据、工件、本工具按 projectId 隔离的资料/任务/历史。
   */
  loadProjectSession(projectId: string): Promise<ProjectSessionSnapshot>;
};
