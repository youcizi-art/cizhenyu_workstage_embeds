import { useState, type ReactNode } from 'react';
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels';
import { AgentLoadingOverlay } from './AgentLoadingOverlay';
import { AgentChatComposer } from './AgentChatComposer';
import { AgentChatTimeline } from './AgentChatTimeline';
import { AgentSessionSidebar } from './AgentSessionSidebar';
import type {
  AgentChatMessage,
  AgentCheckpointDiffResult,
  AgentContextBadge,
  AgentLiveTurnState,
  AgentModelOption,
  AgentModelSelection,
  AgentPipelineMode,
  AgentQueuedMessage,
  AgentSessionCommandRequest,
  AgentSessionSummary,
  AgentSlashCommand,
  AgentUploadedAttachment,
  AgentWorkspaceFileItem,
} from './types';

export interface AgentChatWorkspaceProps {
  sessions: AgentSessionSummary[];
  activeSessionId: string | null;
  messages: AgentChatMessage[];
  live: AgentLiveTurnState;
  promptValue: string;
  attachments: AgentUploadedAttachment[];
  uploadingAttachment: boolean;
  queuedMessages?: AgentQueuedMessage[];
  contextBadges?: AgentContextBadge[];
  slashCommands?: AgentSlashCommand[];
  modelOptions?: AgentModelOption[];
  modelSelection?: AgentModelSelection | null;
  onModelSelectionChange?: (next: AgentModelSelection) => void;
  /** 可选执行链路（透传 Composer）；不传则不展示选择器 */
  pipelineMode?: AgentPipelineMode;
  onPipelineModeChange?: (next: AgentPipelineMode) => void;
  welcomeTitle?: string;
  welcomeDescription?: string;
  quickPrompts?: string[];
  placeholder?: string;
  restoringCheckpoint?: boolean;
  deletingSessionId?: string | null;
  loadingWorkspace?: boolean;
  loadingSession?: boolean;
  /** 顶部会话命令执行中（禁用图标） */
  sessionCommandsBusy?: boolean;
  /** 可选右侧业务分栏（由各 Page 工具自行挂载，embeds 不内置业务能力） */
  rightPane?: ReactNode;
  rightPaneOpen?: boolean;
  defaultChatPaneSize?: number;
  onSelectSession: (id: string) => void;
  onStartNewChat: () => void;
  onDeleteSession: (id: string) => void;
  onRenameSession?: (id: string, nextTitle: string) => Promise<void> | void;
  onPromptChange: (val: string) => void;
  onSubmitPrompt: (val: string) => void;
  onSteerNow?: (val: string) => void;
  onRemoveQueued?: (id: string) => void;
  onCancelTurn: () => void;
  onRestoreCheckpoint?: (checkpointId: string) => void;
  onInspectCheckpointDiff?: (checkpointId: string) => Promise<AgentCheckpointDiffResult | null>;
  /** @deprecated 请改用 onSessionCommand */
  onCompactSession?: () => void;
  /** 顶部会话命令（compact / goal / plan / permission） */
  onSessionCommand?: (req: AgentSessionCommandRequest) => void | Promise<void>;
  onForkFromMessage?: (content: string) => void;
  onRespondInteraction?: (interactionId: string, answer: string) => void;
  onUploadAttachment: (file: File) => Promise<void>;
  onRemoveAttachment: (relPath: string) => void;
  onSearchWorkspaceFiles?: (query: string) => Promise<AgentWorkspaceFileItem[]>;
  /** 将消息中的相对/工作区路径解析为可访问 URL（由宿主注入） */
  resolveMediaUrl?: (href: string) => string;
  /** Tauri/WebView 中打开外链（宿主实现 /api/open-url） */
  onOpenMediaUrl?: (url: string) => void;
}

/**
 * 磁帧鱼平台通用 CLI Agent 协作工作台：
 * - 左侧：可折叠历史会话栏（搜索、新建、原地重命名、同步删除）；
 * - 中部：实时流式对话与可展开工具链 + 会话命令图标 + Checkpoint Diff/回退 + 排队/插话/粘贴截图/@文件输入舱；
 * - 右侧：开放业务插件插槽（各工具自行传入；点选改页等业务能力不进 embeds）。
 */
export function AgentChatWorkspace({
  sessions,
  activeSessionId,
  messages,
  live,
  promptValue,
  attachments,
  uploadingAttachment,
  queuedMessages = [],
  contextBadges = [],
  slashCommands,
  modelOptions,
  modelSelection,
  onModelSelectionChange,
  pipelineMode,
  onPipelineModeChange,
  welcomeTitle,
  welcomeDescription,
  quickPrompts = [],
  placeholder,
  restoringCheckpoint = false,
  deletingSessionId = null,
  loadingWorkspace = false,
  loadingSession = false,
  sessionCommandsBusy = false,
  rightPane,
  rightPaneOpen = false,
  defaultChatPaneSize = 42,
  onSelectSession,
  onStartNewChat,
  onDeleteSession,
  onRenameSession,
  onPromptChange,
  onSubmitPrompt,
  onSteerNow,
  onRemoveQueued,
  onCancelTurn,
  onRestoreCheckpoint,
  onInspectCheckpointDiff,
  onCompactSession,
  onSessionCommand,
  onForkFromMessage,
  onRespondInteraction,
  onUploadAttachment,
  onRemoveAttachment,
  onSearchWorkspaceFiles,
  resolveMediaUrl,
  onOpenMediaUrl,
}: AgentChatWorkspaceProps) {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const showRightPane = Boolean(rightPane && rightPaneOpen);

  const chatPane = (
    <div
      className={`relative flex h-full min-h-0 flex-col ${
        !showRightPane ? 'mx-auto w-full max-w-4xl px-4 py-4 sm:px-6' : ''
      }`}
    >
      {loadingSession && <AgentLoadingOverlay embedded />}
      <div
        className={`flex min-h-0 flex-1 flex-col overflow-hidden ${
          !showRightPane
            ? 'rounded-[28px] border border-white/70 bg-white/80 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md'
            : 'bg-transparent'
        }`}
      >
        <AgentChatTimeline
          messages={messages}
          live={live}
          welcomeTitle={welcomeTitle}
          welcomeDescription={welcomeDescription}
          quickPrompts={quickPrompts}
          restoringCheckpoint={restoringCheckpoint}
          sessionCommandsBusy={sessionCommandsBusy}
          onPickQuickPrompt={onPromptChange}
          onRestoreCheckpoint={onRestoreCheckpoint}
          onInspectCheckpointDiff={onInspectCheckpointDiff}
          onCompactSession={onCompactSession}
          onSessionCommand={onSessionCommand}
          onForkFromMessage={onForkFromMessage}
          onEditResendMessage={onPromptChange}
          onRespondInteraction={onRespondInteraction}
          resolveMediaUrl={resolveMediaUrl}
          onOpenMediaUrl={onOpenMediaUrl}
        />
        <AgentChatComposer
          value={promptValue}
          placeholder={placeholder}
          isRunning={live.running}
          isStopping={live.stopping}
          contextBadges={contextBadges}
          attachments={attachments}
          uploadingAttachment={uploadingAttachment}
          queuedMessages={queuedMessages}
          slashCommands={slashCommands}
          modelOptions={modelOptions}
          modelSelection={modelSelection}
          onModelSelectionChange={onModelSelectionChange}
          pipelineMode={pipelineMode}
          onPipelineModeChange={onPipelineModeChange}
          onChange={onPromptChange}
          onSubmit={onSubmitPrompt}
          onSteerNow={onSteerNow}
          onRemoveQueued={onRemoveQueued}
          onCancel={onCancelTurn}
          onUploadAttachment={onUploadAttachment}
          onRemoveAttachment={onRemoveAttachment}
          onSearchWorkspaceFiles={onSearchWorkspaceFiles}
        />
      </div>
    </div>
  );

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden bg-[#f3f1ec]">
      {loadingWorkspace && <AgentLoadingOverlay embedded />}
      <AgentSessionSidebar
        sessions={sessions}
        activeSessionId={activeSessionId}
        collapsed={sidebarCollapsed}
        isRunning={live.running}
        deletingSessionId={deletingSessionId}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
        onSelectSession={onSelectSession}
        onStartNewChat={onStartNewChat}
        onDeleteSession={onDeleteSession}
        onRenameSession={onRenameSession}
      />

      <div className="relative min-w-0 flex-1 overflow-hidden bg-transparent">
        {showRightPane ? (
          <PanelGroup direction="horizontal" className="h-full">
            <Panel defaultSize={defaultChatPaneSize} minSize={28} maxSize={65} className="h-full">
              {chatPane}
            </Panel>
            <PanelResizeHandle className="w-1 bg-zinc-900/5 transition hover:bg-zinc-900/25" />
            <Panel defaultSize={100 - defaultChatPaneSize} minSize={35} className="h-full">
              {rightPane}
            </Panel>
          </PanelGroup>
        ) : (
          <div className="flex h-full justify-center bg-[#f3f1ec]">{chatPane}</div>
        )}
      </div>
    </div>
  );
}
