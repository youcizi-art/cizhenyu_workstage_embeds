import { useEffect, useMemo, useRef, useState } from 'react';
import { Dropdown, Input, Modal, Popconfirm, Popover, Tooltip } from 'antd';
import {
  AlertCircle,
  Bot,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  Crosshair,
  FileDiff,
  GitBranch,
  History,
  ListTodo,
  Loader2,
  Minimize2,
  Pencil,
  Shield,
  ShieldAlert,
  Sparkles,
  User,
  Wrench,
} from 'lucide-react';
import { ChatMarkdown } from './AgentChatMarkdown';
import type {
  AgentChatEvent,
  AgentChatMessage,
  AgentCheckpointDiffResult,
  AgentLiveTurnState,
  AgentPermissionPreset,
  AgentSessionCommandRequest,
} from './types';
import {
  resolveAgentCheckpointDiffId,
  resolveAgentCheckpointRestoreId,
} from './types';

const PERMISSION_PRESET_OPTIONS: Array<{
  key: AgentPermissionPreset;
  label: string;
  description: string;
}> = [
  { key: 'read-only', label: '仅可查看', description: '只读，不修改工作区' },
  { key: 'workspace-write', label: '工作区内修改', description: '可写工作区，敏感操作需审批' },
  { key: 'danger-full-access', label: '完全权限', description: '全权限写入，跳过审批' },
];

export interface AgentChatTimelineProps {
  messages: AgentChatMessage[];
  live: AgentLiveTurnState;
  welcomeTitle?: string;
  welcomeDescription?: string;
  quickPrompts?: string[];
  restoringCheckpoint?: boolean;
  sessionCommandsBusy?: boolean;
  onPickQuickPrompt?: (text: string) => void;
  /** 回退到指定工作区快照 ID（宿主实现；通常为 checkpointBeforeId） */
  onRestoreCheckpoint?: (checkpointId: string) => void;
  onInspectCheckpointDiff?: (checkpointId: string) => Promise<AgentCheckpointDiffResult | null>;
  /** @deprecated 请改用 onSessionCommand({ kind: 'compact' }) */
  onCompactSession?: () => void;
  /** 顶部会话命令（compact / goal / plan / permission）；宿主接 DSH commands.execute 或降级 prompt */
  onSessionCommand?: (req: AgentSessionCommandRequest) => void | Promise<void>;
  onForkFromMessage?: (content: string) => void;
  onEditResendMessage?: (content: string) => void;
  onRespondInteraction?: (interactionId: string, answer: string) => void;
  /** 将消息中的相对/工作区路径解析为可访问 URL */
  resolveMediaUrl?: (href: string) => string;
  /** Tauri/WebView 中打开外链（宿主实现 /api/open-url） */
  onOpenMediaUrl?: (url: string) => void;
}

function formatElapsed(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

/** 可展开的单步执行记录（支持查看完整工具入参/出参详情） */
function StepEventRow({ ev, settled = false }: { ev: AgentChatEvent; settled?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const fullDetail = [
    ev.detail || '',
    ev.toolArgs ? `入参:\n${ev.toolArgs}` : '',
    ev.toolOutput ? `输出:\n${ev.toolOutput}` : '',
  ]
    .filter(Boolean)
    .join('\n\n');
  const hasDetail = fullDetail.length > 0;
  // 历史回合或已收口步骤：即使后端曾留下 running 也不再转圈
  const showSpinner = ev.status === 'running' && !settled;

  return (
    <div className="rounded-xl border border-zinc-200/70 bg-white/80 px-2.5 py-1.5 text-xs">
      <div
        role={hasDetail ? 'button' : undefined}
        tabIndex={hasDetail ? 0 : undefined}
        onClick={() => hasDetail && setExpanded((v) => !v)}
        onKeyDown={(e) => {
          if (hasDetail && (e.key === 'Enter' || e.key === ' ')) {
            e.preventDefault();
            setExpanded((v) => !v);
          }
        }}
        className={`flex items-center gap-1.5 ${hasDetail ? 'cursor-pointer select-none' : ''}`}
      >
        {showSpinner ? (
          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-zinc-700" />
        ) : ev.kind === 'error' || ev.status === 'error' ? (
          <AlertCircle className="h-3.5 w-3.5 shrink-0 text-red-500" />
        ) : ev.kind === 'thinking' ? (
          <Brain className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
        ) : ev.kind === 'tool_call' || ev.kind === 'tool_result' ? (
          <Wrench className="h-3.5 w-3.5 shrink-0 text-zinc-600" />
        ) : (
          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
        )}
        <span className="min-w-0 flex-1 truncate font-medium text-zinc-800">{ev.title}</span>
        {hasDetail && (
          <span className="inline-flex shrink-0 items-center text-zinc-400">
            {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          </span>
        )}
      </div>
      {hasDetail && expanded && (
        <pre className="mt-1.5 max-h-60 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[#fafaf8] p-2 font-mono text-[11px] leading-relaxed text-zinc-600 ring-1 ring-zinc-200/70">
          {fullDetail}
        </pre>
      )}
    </div>
  );
}

/**
 * 平台通用 CLI Agent 对话过程流：
 * - 实时增量流式正文与思维链展示；
 * - 工具调用入参/出参可点击展开；
 * - 顶部会话命令图标（压缩 / 目标 / 计划 / 权限，对齐原生 DSH）；
 * - 运行中内联审批 / 提问卡片；
 * - 历史消息编辑重发 / 分叉新会话 / 一键复制；
 * - Checkpoint 变更 Diff 预览与秒级回退。
 */
export function AgentChatTimeline({
  messages,
  live,
  welcomeTitle = 'AI Agent 协作工作台',
  welcomeDescription = '发送指令后，底层 CLI Agent 将按项目规范执行工具调用并实时同步进展。',
  quickPrompts = [],
  restoringCheckpoint = false,
  sessionCommandsBusy = false,
  onPickQuickPrompt,
  onRestoreCheckpoint,
  onInspectCheckpointDiff,
  onCompactSession,
  onSessionCommand,
  onForkFromMessage,
  onEditResendMessage,
  onRespondInteraction,
  resolveMediaUrl,
  onOpenMediaUrl,
}: AgentChatTimelineProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');
  const [diffModal, setDiffModal] = useState<{
    open: boolean;
    loading: boolean;
    hash: string;
    data: AgentCheckpointDiffResult | null;
    error: string | null;
  }>({ open: false, loading: false, hash: '', data: null, error: null });

  const shortCheckpointLabel = (id: string) => {
    const s = String(id || '');
    if (s.length <= 14) return s;
    return `${s.slice(0, 12)}…`;
  };
  const [customInteractionText, setCustomInteractionText] = useState('');

  useEffect(() => {
    if (!live.running) return undefined;
    setNowMs(Date.now());
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live.running]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, live.events.length, live.running, live.phaseText, live.streamingText]);

  const thinkingEvents = useMemo(
    () => live.events.filter((ev) => ev.kind === 'thinking' && ev.detail),
    [live.events],
  );
  const latestThinking = thinkingEvents[thinkingEvents.length - 1] || null;

  // 从实时事件流中聚合最新增量正文，确保长任务进行中即可边看边读
  const liveStreamBody = useMemo(() => {
    if (live.streamingText && live.streamingText.trim()) return live.streamingText.trim();
    const textEvents = live.events.filter((ev) => ev.kind === 'text' && (ev.detail || ev.title));
    if (textEvents.length === 0) return '';
    return textEvents
      .map((ev) => (ev.detail || ev.title || '').trim())
      .filter(Boolean)
      .join('\n\n');
  }, [live.events, live.streamingText]);

  const latestActiveError = useMemo(() => {
    for (let i = live.events.length - 1; i >= 0; i -= 1) {
      const ev = live.events[i];
      if (ev.kind === 'error') return ev;
      if (ev.kind === 'tool_call' || ev.kind === 'tool_result' || ev.kind === 'text') return null;
    }
    return null;
  }, [live.events]);

  const elapsedSec =
    live.running && live.startedAtMs ? Math.max(0, Math.floor((nowMs - live.startedAtMs) / 1000)) : 0;
  const quietSec =
    live.running && live.lastActivityAtMs
      ? Math.max(0, Math.floor((nowMs - live.lastActivityAtMs) / 1000))
      : 0;

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleOpenDiff = async (hash: string) => {
    if (!onInspectCheckpointDiff) return;
    setDiffModal({ open: true, loading: true, hash, data: null, error: null });
    try {
      const data = await onInspectCheckpointDiff(hash);
      setDiffModal({ open: true, loading: false, hash, data, error: null });
    } catch (err) {
      setDiffModal({
        open: true,
        loading: false,
        hash,
        data: null,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  };

  const commandsLocked = live.running || sessionCommandsBusy;
  const showSessionToolbar = Boolean(onSessionCommand || onCompactSession);
  const iconBtnClass =
    'inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-zinc-200 bg-white/80 text-zinc-600 transition hover:border-zinc-300 hover:text-zinc-900 disabled:cursor-not-allowed disabled:opacity-40';

  const runSessionCommand = async (req: AgentSessionCommandRequest) => {
    if (onSessionCommand) {
      await onSessionCommand(req);
      return;
    }
    if (req.kind === 'compact' && onCompactSession) {
      onCompactSession();
    }
  };

  const submitGoal = async () => {
    const text = goalDraft.trim();
    if (!text || commandsLocked) return;
    setGoalOpen(false);
    setGoalDraft('');
    await runSessionCommand({ kind: 'goal', goalText: text });
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* 顶部会话命令（对齐原生 DSH：仅图标 + tooltip；去掉不准的上下文估算） */}
      {showSessionToolbar && (
        <div className="flex shrink-0 items-center justify-end gap-1.5 border-b border-zinc-900/5 bg-white/40 px-5 py-1.5">
          <Tooltip title="压缩上下文 (/compact)">
            <button
              type="button"
              disabled={commandsLocked || messages.length === 0}
              aria-label="压缩上下文"
              className={iconBtnClass}
              onClick={() => void runSessionCommand({ kind: 'compact' })}
            >
              <Minimize2 className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Popover
            trigger="click"
            open={goalOpen}
            onOpenChange={(open) => {
              if (commandsLocked) return;
              setGoalOpen(open);
              if (!open) setGoalDraft('');
            }}
            placement="bottomRight"
            content={
              <div className="w-72 space-y-2">
                <div className="text-xs font-medium text-zinc-800">设置会话目标 (/goal)</div>
                <Input.TextArea
                  value={goalDraft}
                  onChange={(e) => setGoalDraft(e.target.value)}
                  rows={3}
                  placeholder="描述本会话要持续完成的目标…"
                  onPressEnter={(e) => {
                    if (!e.shiftKey) {
                      e.preventDefault();
                      void submitGoal();
                    }
                  }}
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    className="rounded-lg px-2.5 py-1 text-xs text-zinc-500 hover:bg-zinc-100"
                    onClick={() => {
                      setGoalOpen(false);
                      setGoalDraft('');
                    }}
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={!goalDraft.trim() || commandsLocked}
                    className="rounded-lg bg-zinc-900 px-2.5 py-1 text-xs font-medium text-white disabled:opacity-40"
                    onClick={() => void submitGoal()}
                  >
                    确认
                  </button>
                </div>
              </div>
            }
          >
            <Tooltip title="目标 (/goal)">
              <button
                type="button"
                disabled={commandsLocked}
                aria-label="目标"
                className={iconBtnClass}
              >
                <Crosshair className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </Popover>

          <Tooltip title="计划模式 (/plan)">
            <button
              type="button"
              disabled={commandsLocked}
              aria-label="计划"
              className={iconBtnClass}
              onClick={() => void runSessionCommand({ kind: 'plan' })}
            >
              <ListTodo className="h-3.5 w-3.5" />
            </button>
          </Tooltip>

          <Dropdown
            trigger={['click']}
            disabled={commandsLocked}
            menu={{
              items: PERMISSION_PRESET_OPTIONS.map((opt) => ({
                key: opt.key,
                label: (
                  <div className="py-0.5">
                    <div className="text-xs font-medium text-zinc-800">{opt.label}</div>
                    <div className="text-[11px] text-zinc-500">{opt.description}</div>
                  </div>
                ),
                onClick: () =>
                  void runSessionCommand({ kind: 'permission', permissionPreset: opt.key }),
              })),
            }}
          >
            <Tooltip title="权限 (/permission)">
              <button
                type="button"
                disabled={commandsLocked}
                aria-label="权限"
                className={iconBtnClass}
              >
                <Shield className="h-3.5 w-3.5" />
              </button>
            </Tooltip>
          </Dropdown>
        </div>
      )}

      <div className="flex-1 space-y-5 overflow-y-auto px-5 py-6 sm:px-6">
        {messages.length === 0 && !live.running && (
          <div className="rounded-[28px] border border-white/70 bg-white/80 p-6 shadow-[0_30px_80px_rgba(24,24,27,0.08)] backdrop-blur-md sm:p-8">
            <div className="mb-2 flex items-center gap-2 text-zinc-900">
              <Sparkles className="h-4 w-4 text-zinc-900" />
              <span className="text-sm font-semibold tracking-tight sm:text-base">
                {welcomeTitle}
              </span>
            </div>
            <p className="text-[15px] leading-relaxed text-zinc-600">{welcomeDescription}</p>
            {quickPrompts.length > 0 && (
              <div className="mt-5 flex flex-wrap gap-2">
                {quickPrompts.map((p, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => onPickQuickPrompt?.(p)}
                    className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3 py-2 text-left text-sm font-medium text-zinc-700 transition hover:border-zinc-300 hover:bg-white"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {messages.map((msg) =>
          msg.role === 'user' ? (
            <div key={msg.id} className="group flex flex-col items-end gap-1">
              <div className="flex max-w-[88%] items-start gap-2 rounded-2xl rounded-tr-sm bg-zinc-900 px-4 py-3 text-sm leading-relaxed text-zinc-50 shadow-lg shadow-zinc-900/15">
                <span className="whitespace-pre-wrap">{msg.content}</span>
                <User className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-400" />
              </div>
              <div className="flex items-center gap-1 opacity-0 transition group-hover:opacity-100">
                {onEditResendMessage && (
                  <button
                    type="button"
                    onClick={() => onEditResendMessage(msg.content)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] text-zinc-500 ring-1 ring-zinc-200 hover:text-zinc-900"
                  >
                    <Pencil className="h-2.5 w-2.5" />
                    <span>填入编辑</span>
                  </button>
                )}
                {onForkFromMessage && (
                  <button
                    type="button"
                    disabled={live.running}
                    onClick={() => onForkFromMessage(msg.content)}
                    className="inline-flex items-center gap-1 rounded-full bg-white/80 px-2 py-0.5 text-[11px] text-zinc-500 ring-1 ring-zinc-200 hover:text-zinc-900 disabled:opacity-40"
                  >
                    <GitBranch className="h-2.5 w-2.5" />
                    <span>新对话重跑</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div key={msg.id} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-zinc-500">
                <div className="flex items-center gap-1.5">
                  <Bot className="h-3.5 w-3.5 text-zinc-700" />
                  <span>{msg.agentId === 'opencode_agent' ? 'OpenCode Agent' : 'CIZHENYU Agent'}</span>
                  {msg.toolCalls && msg.toolCalls.length > 0 && (
                    <span className="rounded-md bg-[#fafaf8] px-1.5 py-0.5 text-[11px] text-zinc-500 ring-1 ring-zinc-200">
                      调用 {msg.toolCalls.length} 项工具
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="复制回复内容"
                    onClick={() => void handleCopy(msg.id, msg.content)}
                    className="inline-flex items-center gap-1 rounded-full border border-zinc-200/80 bg-white/80 px-2 py-0.5 text-[11px] text-zinc-500 transition hover:text-zinc-900"
                  >
                    {copiedId === msg.id ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>已复制</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>复制</span>
                      </>
                    )}
                  </button>

                  {resolveAgentCheckpointDiffId(msg) && onInspectCheckpointDiff && (
                    <button
                      type="button"
                      onClick={() => void handleOpenDiff(resolveAgentCheckpointDiffId(msg)!)}
                      className="inline-flex items-center gap-1 rounded-full border border-zinc-300/80 bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-white"
                    >
                      <FileDiff className="h-3 w-3" />
                      <span>查看变更</span>
                    </button>
                  )}

                  {resolveAgentCheckpointRestoreId(msg) && onRestoreCheckpoint && (
                    <Popconfirm
                      title="回退到本轮开始前？"
                      description={`将工作区恢复至快照 ${shortCheckpointLabel(resolveAgentCheckpointRestoreId(msg)!)}（回退前会自动备份当前改动）。`}
                      okText="确认回退"
                      cancelText="取消"
                      onConfirm={() => onRestoreCheckpoint(resolveAgentCheckpointRestoreId(msg)!)}
                    >
                      <button
                        type="button"
                        disabled={restoringCheckpoint || live.running}
                        className="inline-flex items-center gap-1 rounded-full border border-zinc-300/80 bg-white/80 px-2.5 py-0.5 text-[11px] font-medium text-zinc-600 transition hover:border-zinc-400 hover:bg-white disabled:opacity-40"
                      >
                        <History className="h-3 w-3" />
                        <span>回退</span>
                      </button>
                    </Popconfirm>
                  )}
                </div>
              </div>

              {msg.steps && msg.steps.length > 0 && (
                <details className="rounded-2xl border border-zinc-200 bg-[#fafaf8] px-3.5 py-2.5">
                  <summary className="cursor-pointer select-none text-xs font-medium text-zinc-600">
                    查看本轮思考与工具执行过程（{msg.steps.length} 条记录，点击展开详情）
                  </summary>
                  <div className="mt-2.5 space-y-1.5">
                    {msg.steps.slice(-40).map((ev) => (
                      <StepEventRow key={`${ev.seq}-${ev.timestamp}`} ev={ev} settled />
                    ))}
                  </div>
                </details>
              )}

              <div
                className={`rounded-2xl rounded-tl-sm border px-4 py-3 sm:px-5 sm:py-4 ${
                  msg.ok === false
                    ? 'border-red-200 bg-red-50/70 text-red-800'
                    : 'border-white/70 bg-white/80 text-zinc-800 shadow-[0_8px_24px_rgba(24,24,27,0.04)] backdrop-blur-sm'
                }`}
              >
                <ChatMarkdown
                  content={msg.content}
                  tone={msg.ok === false ? 'error' : 'default'}
                  resolveUrl={resolveMediaUrl}
                  onOpenUrl={onOpenMediaUrl}
                />
              </div>
            </div>
          ),
        )}

        {live.running && (
          <div
            className={`space-y-3 rounded-[28px] border p-4 shadow-[0_30px_80px_rgba(24,24,27,0.06)] backdrop-blur-md sm:p-5 ${
              live.stopping
                ? 'border-amber-300/90 bg-amber-50/70'
                : 'border-white/70 bg-white/80'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                className={`flex min-w-0 items-center gap-2 text-sm font-semibold ${
                  live.stopping ? 'text-amber-900' : 'text-zinc-900'
                }`}
              >
                {live.stopping ? (
                  <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-amber-600" />
                ) : (
                  <span className="relative flex h-2.5 w-2.5 shrink-0">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-zinc-500 opacity-60" />
                    <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-zinc-900" />
                  </span>
                )}
                <span className="truncate">{live.phaseText || 'Agent 正在执行任务…'}</span>
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {live.currentTool && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#fafaf8] px-2.5 py-0.5 text-[11px] font-medium text-zinc-700 ring-1 ring-zinc-200">
                    <Wrench className="h-2.5 w-2.5" />
                    <span className="max-w-[130px] truncate">{live.currentTool}</span>
                  </span>
                )}
                {live.stepCount > 0 && (
                  <span className="rounded-full bg-zinc-900 px-2.5 py-0.5 text-[11px] font-semibold text-white">
                    步骤 {live.stepCount}
                  </span>
                )}
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-0.5 font-mono text-[11px] font-semibold text-zinc-700 ring-1 ring-zinc-200">
                  <Clock className="h-2.5 w-2.5 text-zinc-600" />
                  {formatElapsed(elapsedSec)}
                </span>
              </div>
            </div>

            {latestActiveError && (
              <div className="rounded-2xl border border-red-300 bg-red-50/90 px-3.5 py-2.5 text-sm text-red-900">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 font-semibold text-red-700">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>{latestActiveError.title}</span>
                  </div>
                  <span className="rounded-full border border-red-300 bg-white px-2.5 py-0.5 text-[11px] font-medium text-red-700">
                    可在顶栏「模型与接入」切换模型或检查凭证
                  </span>
                </div>
                {latestActiveError.detail && (
                  <div className="mt-1.5 whitespace-pre-wrap break-all font-mono text-xs leading-relaxed text-red-800/95">
                    {latestActiveError.detail}
                  </div>
                )}
              </div>
            )}

            {/* 内联交互式审批 / 提问卡片 */}
            {live.pendingInteraction && onRespondInteraction && (
              <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-3.5 text-sm text-amber-950">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                  <ShieldAlert className="h-4 w-4 shrink-0" />
                  <span>{live.pendingInteraction.title}</span>
                </div>
                {live.pendingInteraction.description && (
                  <p className="mt-1 text-xs leading-relaxed text-amber-900/90">
                    {live.pendingInteraction.description}
                  </p>
                )}
                {live.pendingInteraction.options && live.pendingInteraction.options.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {live.pendingInteraction.options.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => onRespondInteraction(live.pendingInteraction!.id, opt.value)}
                        className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                          opt.recommended
                            ? 'bg-zinc-900 text-white hover:bg-zinc-800'
                            : 'border border-amber-300 bg-white text-amber-900 hover:bg-amber-100'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}
                {live.pendingInteraction.allowCustomInput && (
                  <div className="mt-2.5 flex items-center gap-2">
                    <input
                      value={customInteractionText}
                      onChange={(e) => setCustomInteractionText(e.target.value)}
                      placeholder="输入你的回复…"
                      className="min-w-0 flex-1 rounded-xl border border-amber-300 bg-white px-3 py-1.5 text-xs outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const ans = customInteractionText.trim();
                        if (!ans) return;
                        setCustomInteractionText('');
                        onRespondInteraction(live.pendingInteraction!.id, ans);
                      }}
                      className="rounded-xl bg-zinc-900 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      发送确认
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* 实时思考过程摘要 */}
            {latestThinking?.detail && (
              <div className="rounded-2xl border border-zinc-200/80 bg-[#fafaf8] px-3.5 py-2.5 text-xs leading-relaxed text-zinc-600">
                <div className="mb-1 flex items-center gap-1.5 font-semibold text-zinc-700">
                  <Brain className="h-3.5 w-3.5" />
                  <span>实时推理</span>
                </div>
                <div className="max-h-32 overflow-y-auto whitespace-pre-wrap">
                  {latestThinking.detail}
                </div>
              </div>
            )}

            {/* 实时增量正文流（不再等待整轮结束才看到正文） */}
            {liveStreamBody && (
              <div className="rounded-2xl border border-zinc-200/80 bg-white px-4 py-3 text-sm text-zinc-800">
                <ChatMarkdown
                  content={liveStreamBody}
                  resolveUrl={resolveMediaUrl}
                  onOpenUrl={onOpenMediaUrl}
                />
              </div>
            )}

            {/* 可展开的实时步骤列表 */}
            {live.events.length > 0 && (
              <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                {live.events.slice(-20).map((ev) => (
                  <StepEventRow
                    key={`${ev.seq}-${ev.timestamp}`}
                    ev={ev}
                    settled={!live.running}
                  />
                ))}
              </div>
            )}

            {quietSec >= 12 && !live.stopping && (
              <div className="text-[11px] text-zinc-400">
                已静默 {quietSec}s，模型可能正在生成大段代码或等待工具执行，可在下方输入框继续排队下一条指令或点击「立即插话」纠偏。
              </div>
            )}
          </div>
        )}

        <div ref={bottomRef} />
      </div>

      {/* Checkpoint 变更 Diff 预览弹窗 */}
      <Modal
        open={diffModal.open}
        title={`工作区快照变更预览 · ${shortCheckpointLabel(diffModal.hash)}`}
        width={760}
        footer={null}
        onCancel={() => setDiffModal((prev) => ({ ...prev, open: false }))}
      >
        {diffModal.loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-zinc-500">
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            正在读取工作区快照变更…
          </div>
        ) : diffModal.error ? (
          <div className="rounded-xl bg-red-50 p-3 text-sm text-red-700">{diffModal.error}</div>
        ) : diffModal.data ? (
          <div className="space-y-3">
            {diffModal.data.subject && (
              <div className="text-xs font-medium text-zinc-700">{diffModal.data.subject}</div>
            )}
            {diffModal.data.files.length > 0 && (
              <div className="rounded-xl border border-zinc-200 bg-[#fafaf8] p-3">
                <div className="mb-1.5 text-xs font-semibold text-zinc-700">
                  变更文件（{diffModal.data.files.length}）
                </div>
                <div className="max-h-40 space-y-1 overflow-y-auto font-mono text-xs">
                  {diffModal.data.files.map((f, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="inline-flex w-5 justify-center rounded bg-zinc-200/80 text-[10px] font-bold text-zinc-700">
                        {f.status}
                      </span>
                      <span className="truncate text-zinc-800">{f.path}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            {diffModal.data.patch && (
              <pre className="max-h-80 overflow-auto rounded-xl bg-zinc-950 p-3 font-mono text-[11px] leading-relaxed text-zinc-100">
                {diffModal.data.patch}
              </pre>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
