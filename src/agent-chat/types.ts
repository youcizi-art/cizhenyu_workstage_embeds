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
  checkpointHash?: string | null;
  estimatedTokens?: number;
  createdAt: string;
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

export interface AgentWorkspaceFileItem {
  path: string;
  size?: number;
}

export interface AgentCheckpointDiffResult {
  ok: boolean;
  hash: string;
  subject?: string;
  date?: string;
  stat?: string;
  files: Array<{ status: string; path: string }>;
  patch?: string;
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
