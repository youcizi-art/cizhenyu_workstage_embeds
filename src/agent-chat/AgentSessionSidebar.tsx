import { useState } from 'react';
import { Popconfirm } from 'antd';
import {
  Check,
  Loader2,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { AgentSessionSummary } from './types';

export interface AgentSessionSidebarProps {
  sessions: AgentSessionSummary[];
  activeSessionId: string | null;
  collapsed: boolean;
  isRunning: boolean;
  deletingSessionId?: string | null;
  onToggleCollapse: () => void;
  onSelectSession: (id: string) => void;
  onStartNewChat: () => void;
  onDeleteSession: (id: string) => void;
  onRenameSession?: (id: string, nextTitle: string) => Promise<void> | void;
}

/**
 * 平台通用 CLI Agent 历史会话侧栏：
 * - 支持新建、搜索过滤、双击/点击原地重命名、同步删除底层原生会话与折叠动画。
 */
export function AgentSessionSidebar({
  sessions,
  activeSessionId,
  collapsed,
  isRunning,
  deletingSessionId = null,
  onToggleCollapse,
  onSelectSession,
  onStartNewChat,
  onDeleteSession,
  onRenameSession,
}: AgentSessionSidebarProps) {
  const isInNewChat = activeSessionId === null;
  const [searchQuery, setSearchQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [savingRename, setSavingRename] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredSessions = normalizedQuery
    ? sessions.filter(
        (s) =>
          s.title.toLowerCase().includes(normalizedQuery) ||
          (s.lastMessagePreview || '').toLowerCase().includes(normalizedQuery),
      )
    : sessions;

  const beginRename = (session: AgentSessionSummary) => {
    if (!onRenameSession) return;
    setEditingId(session.id);
    setEditingTitle(session.title);
  };

  const commitRename = async () => {
    if (!editingId || !onRenameSession) {
      setEditingId(null);
      return;
    }
    const next = editingTitle.trim();
    const targetId = editingId;
    setEditingId(null);
    if (!next) return;
    setSavingRename(true);
    try {
      await onRenameSession(targetId, next);
    } finally {
      setSavingRename(false);
    }
  };

  return (
    <aside
      className={`relative flex shrink-0 flex-col overflow-hidden border-r border-zinc-900/5 bg-white/45 backdrop-blur-sm transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
        collapsed ? 'w-11' : 'w-60'
      }`}
    >
      {/* 收起态 */}
      <div
        className={`flex flex-col items-center gap-2 py-3 transition-opacity duration-200 ${
          collapsed ? 'opacity-100' : 'pointer-events-none absolute opacity-0'
        }`}
        aria-hidden={!collapsed}
      >
        <button
          type="button"
          title="展开聊天记录栏"
          onClick={onToggleCollapse}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/80 hover:text-zinc-900"
        >
          <PanelLeftOpen className="h-4 w-4" />
        </button>
        <button
          type="button"
          title={isInNewChat ? '当前已在新对话中' : '新建对话'}
          disabled={isRunning || isInNewChat}
          onClick={onStartNewChat}
          className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-zinc-900 text-white shadow-lg shadow-zinc-900/15 transition hover:bg-zinc-800 disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {/* 展开态 */}
      <div
        className={`flex min-h-0 flex-1 flex-col transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          collapsed
            ? 'pointer-events-none absolute inset-0 translate-x-[-8px] opacity-0'
            : 'relative translate-x-0 opacity-100'
        }`}
        aria-hidden={collapsed}
      >
        <div className="flex h-12 shrink-0 items-center justify-between border-b border-zinc-900/5 px-3.5">
          <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-500">
            历史对话
          </span>
          <button
            type="button"
            title="收起侧栏"
            onClick={onToggleCollapse}
            className="inline-flex h-7 w-7 items-center justify-center rounded-full text-zinc-500 transition hover:bg-white/80 hover:text-zinc-900"
          >
            <PanelLeftClose className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="space-y-2 p-3 pb-2">
          <button
            type="button"
            disabled={isRunning || isInNewChat}
            onClick={onStartNewChat}
            className={`flex w-full items-center justify-center gap-1.5 rounded-2xl border px-3 py-2 text-sm font-medium transition ${
              isInNewChat
                ? 'border-zinc-900 bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                : 'border-zinc-300/80 bg-white/80 text-zinc-700 hover:border-zinc-400 hover:bg-white'
            } disabled:cursor-default disabled:opacity-80`}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isInNewChat ? '当前为新对话' : '新建对话'}</span>
          </button>

          {sessions.length > 4 && (
            <div className="flex items-center gap-1.5 rounded-xl border border-zinc-200/80 bg-white/75 px-2.5 py-1.5 text-xs text-zinc-600 focus-within:border-zinc-400">
              <Search className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="筛选历史对话…"
                className="min-w-0 flex-1 bg-transparent text-xs text-zinc-800 outline-none placeholder:text-zinc-400"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="rounded-full p-0.5 text-zinc-400 hover:text-zinc-700"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          )}
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-3">
          {filteredSessions.length === 0 ? (
            <div className="px-2 py-8 text-center text-xs leading-relaxed text-zinc-400">
              {sessions.length === 0
                ? '暂无历史对话，发送首条指令后将自动归档在此。'
                : '没有匹配的会话记录'}
            </div>
          ) : (
            filteredSessions.map((s) => {
              const active = s.id === activeSessionId;
              const engineTag = s.agentId === 'opencode_agent' ? 'OC' : 'DSH';
              const isEditing = editingId === s.id;

              return (
                <div
                  key={s.id}
                  role="button"
                  tabIndex={collapsed ? -1 : 0}
                  onClick={() => {
                    if (!isEditing) onSelectSession(s.id);
                  }}
                  onDoubleClick={() => beginRename(s)}
                  onKeyDown={(e) => {
                    if (!isEditing && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      onSelectSession(s.id);
                    }
                  }}
                  className={`group flex cursor-pointer items-center justify-between gap-1.5 rounded-2xl px-3 py-2.5 text-sm transition ${
                    active
                      ? 'bg-zinc-900 font-medium text-white shadow-lg shadow-zinc-900/15'
                      : 'text-zinc-600 hover:bg-white/80 hover:text-zinc-900'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-center gap-1.5">
                    <MessageSquare
                      className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-white/80' : 'text-zinc-400'}`}
                    />
                    {isEditing ? (
                      <input
                        autoFocus
                        value={editingTitle}
                        disabled={savingRename}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => setEditingTitle(e.target.value)}
                        onBlur={() => void commitRename()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void commitRename();
                          } else if (e.key === 'Escape') {
                            setEditingId(null);
                          }
                        }}
                        className="min-w-0 flex-1 rounded-md bg-white px-1.5 py-0.5 text-xs font-medium text-zinc-900 outline-none ring-1 ring-zinc-300"
                      />
                    ) : (
                      <span className="truncate" title={s.title}>
                        {s.title}
                      </span>
                    )}
                  </div>

                  <div className="flex shrink-0 items-center gap-0.5">
                    {isEditing ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void commitRename();
                        }}
                        className="rounded-full p-1 text-emerald-400 hover:bg-white/10"
                      >
                        <Check className="h-3 w-3" />
                      </button>
                    ) : (
                      <>
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-medium ${
                            active
                              ? 'bg-white/15 text-white/80'
                              : 'bg-[#fafaf8] text-zinc-500 ring-1 ring-zinc-200'
                          }`}
                        >
                          {engineTag}
                        </span>

                        {onRenameSession && (
                          <button
                            type="button"
                            title="重命名对话"
                            onClick={(e) => {
                              e.stopPropagation();
                              beginRename(s);
                            }}
                            className={`rounded-full p-1 opacity-0 transition group-hover:opacity-100 ${
                              active
                                ? 'text-white/60 hover:bg-white/10 hover:text-white'
                                : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800'
                            }`}
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                        )}

                        <Popconfirm
                          title="彻底删除此对话？"
                          description="若该对话正在运行，将先强制停止底层 Agent 任务并同步彻底清除 DSH / OpenCode 会话记录。"
                          okText="彻底删除"
                          okButtonProps={{ danger: true }}
                          cancelText="取消"
                          disabled={Boolean(deletingSessionId)}
                          onConfirm={(e) => {
                            e?.stopPropagation();
                            onDeleteSession(s.id);
                          }}
                          onCancel={(e) => e?.stopPropagation()}
                        >
                          <button
                            type="button"
                            title="停止并彻底删除此对话及底层 Agent 会话"
                            disabled={Boolean(deletingSessionId)}
                            onClick={(e) => e.stopPropagation()}
                            className={`rounded-full p-1 transition disabled:opacity-40 ${
                              active
                                ? 'text-white/50 hover:bg-white/10 hover:text-white'
                                : 'text-zinc-400 hover:bg-red-50 hover:text-red-600'
                            } ${
                              deletingSessionId === s.id
                                ? 'text-red-500 opacity-100'
                                : 'opacity-0 group-hover:opacity-100'
                            }`}
                          >
                            {deletingSessionId === s.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <Trash2 className="h-3 w-3" />
                            )}
                          </button>
                        </Popconfirm>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </aside>
  );
}
