/** Deploy 桥 / 工作台 Host 共用 DTO */

export type ProjectSummary = {
  id: string;
  /** 展示名；缺省时可用 displayName / folderName / id */
  name?: string;
  folderName?: string;
  path?: string;
  siteKey?: string;
  siteOrigin?: string;
  siteUrl?: string;
  displayName?: string | null;
  cmsLinked?: boolean;
};

export type CmsContext = {
  loggedIn: boolean;
  origin?: string | null;
  username?: string | null;
  sites?: unknown[];
};

export type CrmContext = {
  loggedIn: boolean;
  origin?: string | null;
  username?: string | null;
};

export type CfContext = {
  authorized: boolean;
  accountId?: string | null;
  zones?: unknown[];
};

export type BridgeContext = {
  ok?: boolean;
  cms?: CmsContext;
  crm?: CrmContext;
  cf?: CfContext;
  projectId?: string | null;
  project?: ProjectSummary | null;
  capabilities?: {
    authActions?: {
      openCms?: boolean;
      openCrm?: boolean;
      openCfAuth?: boolean;
    };
    projectSession?: {
      list?: boolean;
      contextById?: boolean;
    };
    [key: string]: unknown;
  };
  [key: string]: unknown;
};

/**
 * 工具在切换项目后返回的会话快照。
 * 领域页只应消费本对象，禁止继续使用上一项目的缓存。
 */
export type ProjectSessionSnapshot = {
  projectId: string;
  project?: ProjectSummary | null;
  /** 工具自定义工作区态（profile / jobs / …） */
  workspace?: unknown;
  context?: BridgeContext | null;
  [key: string]: unknown;
};
