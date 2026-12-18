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
  /** 点击徽章本身（用于点选后的「改文案/调布局」等快捷动作） */
  onClick?: () => void;
}
