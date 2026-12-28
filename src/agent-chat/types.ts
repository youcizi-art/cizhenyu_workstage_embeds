/**
 * 磁帧鱼平台通用 CLI Agent 会话组件协议类型（供 SEM / SEO / GEO / 视频生成等平台插件复用）。
 */

export interface AgentChatEvent {
  seq: number;
  kind: 'stage' | 'thinking' | 'tool_call' | 'tool_result' | 'text' | 'error' | 'done' | 'interaction' | string;
  title: string;
  detail?: string | null;
  toolName?: string;
  toolArgs?: string;
  toolOutput?: string;
  status?: 'running' | 'success' | 'error' | 'completed' | 'failed' | string | null;
  timestamp: string;
}

export interface AgentPendingInteraction {
  id: string;
  kind: 'approval' | 'question';
  title: string;
  description?: string;
  options?: Array<{ label: string; value: string; recommended?: boolean }>;
  allowCustomInput?: boolean;
}

export interface AgentChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  agentId?: string;
  status?: string;
  ok?: boolean;
  error?: string | null;
  steps?: AgentChatEvent[];
  toolCalls?: string[];
  /**
   * 本轮开始前的工作区快照 ID（推荐回退目标 = 撤销本轮改动）。
   * 由宿主在回合前 create；失败/取消轮次也应尽量保留。
   */
  checkpointBeforeId?: string | null;
  /** 本轮成功结束后的工作区快照 ID（可选；用于查看本轮变更） */
  checkpointAfterId?: string | null;
  /**
   * 不透明快照 ID（兼容字段）。
   * 优先语义：回退用 before；若仅有此字段则按宿主约定解释。
   * @deprecated 请优先写 checkpointBeforeId / checkpointAfterId
   */
  checkpointId?: string | null;
  /** @deprecated 同 checkpointId，旧 Git short hash 时代字段 */
  checkpointHash?: string | null;
  estimatedTokens?: number;
  createdAt: string;
}

/** 解析「回退」按钮应使用的快照 ID：默认回到本轮开始前 */
export function resolveAgentCheckpointRestoreId(
  msg: Pick<AgentChatMessage, 'checkpointBeforeId' | 'checkpointId' | 'checkpointHash'>,
): string | null {
  const id = msg.checkpointBeforeId || msg.checkpointId || msg.checkpointHash || null;
  return id ? String(id) : null;
}

/** 解析「查看变更」应使用的快照 ID：优先本轮结束后快照 */
export function resolveAgentCheckpointDiffId(
  msg: Pick<
    AgentChatMessage,
    'checkpointAfterId' | 'checkpointBeforeId' | 'checkpointId' | 'checkpointHash'
  >,
): string | null {
  const id =
    msg.checkpointAfterId ||
    msg.checkpointBeforeId ||
    msg.checkpointId ||
    msg.checkpointHash ||
    null;
  return id ? String(id) : null;
}

export interface AgentSessionSummary {
  id: string;
  title: string;
  agentId?: string;
  origin?: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
  lastMessagePreview?: string;
}

export interface AgentLiveTurnState {
  running: boolean;
  stopping: boolean;
  turnId: string | null;
  sessionId: string | null;
  agentId: string | null;
  phaseText: string;
  stepCount: number;
  currentTool: string | null;
  toolCalls: string[];
  events: AgentChatEvent[];
  streamingText?: string;
  pendingInteraction?: AgentPendingInteraction | null;
  startedAtMs: number;
  lastActivityAtMs: number;
}

export interface AgentUploadedAttachment {
  name: string;
  relPath: string;
  size: number;
  /** 本地 blob 预览（上传瞬间） */
  previewUrl?: string;
  /** 宿主持久可访问地址（如 /api/.../asset?path=） */
  publicUrl?: string;
}

export interface AgentQueuedMessage {
  id: string;
  content: string;
  createdAt: number;
}

export interface AgentSlashCommand {
  command: string;
  label: string;
  description: string;
  promptTemplate: string;
}

/** 会话顶部工具条：与原生 DSH `/compact` `/goal` `/plan` `/permission` 对齐 */
export type AgentSessionCommandKind = 'compact' | 'goal' | 'plan' | 'permission';

/** 与 DSH 原生 Web 权限预设键一致（不含实验 Auto） */
export type AgentPermissionPreset = 'read-only' | 'workspace-write' | 'danger-full-access';

export interface AgentSessionCommandRequest {
  kind: AgentSessionCommandKind;
  /** kind=goal 时的目标文本 */
  goalText?: string;
  /** kind=permission 时的预设 */
  permissionPreset?: AgentPermissionPreset;
}

export interface AgentWorkspaceFileItem {
  path: string;
  size?: number;
}

export interface AgentCheckpointDiffResult {
  ok: boolean;
  /** 目标快照 ID（兼容旧字段名 hash） */
  hash: string;
  id?: string;
  subject?: string;
  date?: string;
  stat?: string;
  files: Array<{ status: string; path: string }>;
  patch?: string;
  fileCount?: number;
}

export interface AgentContextBadge {
  key: string;
  label: string;
  highlight?: boolean;
  onRemove?: () => void;
}

/** 与原生 Agent UI 对齐的模型 + 思考档位选择（由宿主工具提供目录与默认值） */
export interface AgentModelOption {
  provider: string;
  model: string;
  label: string;
  /** 分组展示用供应商名（如「打折Token（66opc）」） */
  groupLabel?: string;
  /** 空数组表示该模型不提供思考档位控件 */
  reasoningEfforts?: string[];
  /** 工具 modelPolicy 推荐档（输入区选项后展示「推荐」） */
  recommended?: boolean;
  /** 策略不适配时禁用选择 */
  disabled?: boolean;
  /** 悬停完整说明（长模型名 / 不适配原因） */
  title?: string;
}

export interface AgentModelSelection {
  provider: string;
  model: string;
  /** off / high / max …；无思考能力时可为空串 */
  reasoningEffort: string;
}

/**
 * 通用 Agent 回合执行链路（与具体业务门禁解耦）：
 * - auto：默认，由 Agent 根据本回合提示词判定深浅
 * - full：专业用户强制完整纪律
 * - light：专业用户强制轻量（改完即停）
 * 各 Page 工具自行把该值写入 prompt / 服务端契约；embeds 只提供选择 UI。
 */
export type AgentPipelineMode = 'auto' | 'full' | 'light';
