import { useEffect, useMemo, useRef, useState, type DragEvent, type ClipboardEvent } from 'react';
import { Select, Tag, Tooltip } from 'antd';
import { Sender } from '@ant-design/x';
import {
  CornerDownRight,
  FileCode2,
  ListPlus,
  Paperclip,
  SendHorizontal,
  Sparkles,
  Square,
  Terminal,
  UploadCloud,
  X,
} from 'lucide-react';
import { AgentPipelineModePicker } from './AgentPipelineModePicker';
import type {
  AgentContextBadge,
  AgentModelOption,
  AgentModelSelection,
  AgentPipelineMode,
  AgentQueuedMessage,
  AgentSlashCommand,
  AgentUploadedAttachment,
  AgentWorkspaceFileItem,
} from './types';

const EFFORT_LABELS: Record<string, string> = {
  off: '关闭思考',
  low: '轻度思考',
  medium: '中度思考',
  high: '深度思考',
  max: '最强思考',
};

export const DEFAULT_SLASH_COMMANDS: AgentSlashCommand[] = [
  {
    command: '/compact',
    label: '压缩会话上下文',
    description: '总结当前进展与关键决策，压缩冗长历史以释放上下文窗口',
    promptTemplate:
      '请先简明总结本会话到目前为止已完成的改动、关键约束与待办事项，然后继续后续任务（压缩上下文）。',
  },
  {
    command: '/plan',
    label: '先出方案再动手',
    description: '要求 Agent 先审查代码并给出分步实施计划，暂不直接修改文件',
    promptTemplate: '请先审查相关代码并给出清晰的分步实施计划与影响文件清单，先不要修改代码：',
  },
];

export interface AgentChatComposerProps {
  value: string;
  placeholder?: string;
  isRunning: boolean;
  isStopping?: boolean;
  disabled?: boolean;
  contextBadges?: AgentContextBadge[];
  attachments: AgentUploadedAttachment[];
  uploadingAttachment: boolean;
  queuedMessages?: AgentQueuedMessage[];
  slashCommands?: AgentSlashCommand[];
  /** 模型目录（与原生 Agent UI 同源）；有值时显示模型/思考档位选择 */
  modelOptions?: AgentModelOption[];
  modelSelection?: AgentModelSelection | null;
  onModelSelectionChange?: (next: AgentModelSelection) => void;
  /**
   * 可选执行链路：传入 value + onChange 时在输入舱上方显示通用选择器。
   * 默认不展示；业务门禁含义由宿主工具自行解释。
   */
  pipelineMode?: AgentPipelineMode;
  onPipelineModeChange?: (next: AgentPipelineMode) => void;
  onChange: (val: string) => void;
  /** 空闲时直接发送；运行中调用时按排队处理 */
  onSubmit: (val: string) => void;
  /** 运行中立即插话纠偏：停止当前回合后马上发送新指令 */
  onSteerNow?: (val: string) => void;
  onRemoveQueued?: (id: string) => void;
  onCancel: () => void;
  onUploadAttachment: (file: File) => Promise<void>;
  onRemoveAttachment: (relPath: string) => void;
  onSearchWorkspaceFiles?: (query: string) => Promise<AgentWorkspaceFileItem[]>;
}

/**
 * 平台通用 CLI Agent 智能输入舱：
 * - 运行中不锁死：支持排队下一条（Queue）与一键「立即插话纠偏」；
 * - 支持 Ctrl+V 剪贴板直接粘贴截图上传 + 多文件拖拽上传；
 * - 支持 `@` 搜索引用工作区文件 + `/` 唤起快捷命令菜单。
 */
export function AgentChatComposer({
  value,
  placeholder = '输入指令（支持 Ctrl+V 粘贴截图、拖拽文件、@引用文件、/快捷命令），按 Enter 发送…',
  isRunning,
  isStopping = false,
  disabled = false,
  contextBadges = [],
  attachments,
  uploadingAttachment,
  queuedMessages = [],
  slashCommands = DEFAULT_SLASH_COMMANDS,
  modelOptions = [],
  modelSelection = null,
  onModelSelectionChange,
  pipelineMode,
  onPipelineModeChange,
  onChange,
  onSubmit,
  onSteerNow,
  onRemoveQueued,
  onCancel,
  onUploadAttachment,
  onRemoveAttachment,
  onSearchWorkspaceFiles,
}: AgentChatComposerProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [focused, setFocused] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [fileSuggestions, setFileSuggestions] = useState<AgentWorkspaceFileItem[]>([]);

  // 检测末尾 `@query` 用于工作区文件引用补全
  const atMatch = useMemo(() => {
    const m = value.match(/(?:^|\s)@([^\s@]*)$/);
    return m ? m[1] : null;
  }, [value]);

  // 检测行首 `/` 用于快捷命令补全
  const slashSuggestions = useMemo(() => {
    if (!value.startsWith('/') || value.includes(' ')) return [];
    const q = value.toLowerCase();
    return slashCommands.filter((c) => c.command.toLowerCase().startsWith(q));
  }, [value, slashCommands]);

  useEffect(() => {
    if (atMatch === null || !onSearchWorkspaceFiles) {
      setFileSuggestions([]);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      void onSearchWorkspaceFiles(atMatch)
        .then((list) => {
          if (!cancelled) setFileSuggestions((list || []).slice(0, 8));
        })
        .catch(() => {
          if (!cancelled) setFileSuggestions([]);
        });
    }, 150);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [atMatch, onSearchWorkspaceFiles]);

  const handlePaste = (e: ClipboardEvent<HTMLDivElement>) => {
    const items = Array.from(e.clipboardData?.items || []);
    const imageItems = items.filter((it) => it.kind === 'file' && it.type.startsWith('image/'));
    if (imageItems.length === 0) return;
    e.preventDefault();
    for (const item of imageItems) {
      const blob = item.getAsFile();
      if (!blob) continue;
      const ext = blob.type.split('/')[1]?.replace(/[^a-z0-9]/gi, '') || 'png';
      const namedFile = new File([blob], `pasted-${Date.now()}.${ext}`, { type: blob.type });
      void onUploadAttachment(namedFile);
    }
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const files = Array.from(e.dataTransfer?.files || []);
    if (files.length === 0) return;
    for (const f of files.slice(0, 6)) {
      void onUploadAttachment(f);
    }
  };

  const applyFileSuggestion = (filePath: string) => {
    const replaced = value.replace(/(^|\s)@([^\s@]*)$/, `$1@${filePath} `);
    onChange(replaced);
    setFileSuggestions([]);
  };

  const applySlashCommand = (cmd: AgentSlashCommand) => {
    onChange(cmd.promptTemplate);
  };

  const handlePrimarySubmit = (msg: string) => {
    const trimmed = msg.trim();
    if (!trimmed || isStopping || disabled) return;
    // 通用：提交瞬间清空受控输入，避免各宿主重复实现「发送后残留」
    onChange('');
    onSubmit(trimmed);
  };

  const handleSteerNowClick = () => {
    const trimmed = value.trim();
    if (!trimmed || !onSteerNow || isStopping || disabled) return;
    onChange('');
    onSteerNow(trimmed);
  };

  const hasInput = Boolean(value.trim());
  const iconBtn =
    'inline-flex h-6 w-6 items-center justify-center rounded-full transition disabled:opacity-40';

  const currentEfforts = useMemo(() => {
    if (!modelSelection) return [] as string[];
    const hit = modelOptions.find(
      (o) => o.provider === modelSelection.provider && o.model === modelSelection.model,
    );
    return Array.isArray(hit?.reasoningEfforts) ? hit!.reasoningEfforts! : [];
  }, [modelOptions, modelSelection]);

  const modelSelectOptions = useMemo(() => {
    const groups = new Map<string, AgentModelOption[]>();
    for (const o of modelOptions) {
      const g = o.groupLabel || o.provider;
      const list = groups.get(g) || [];
      list.push(o);
      groups.set(g, list);
    }
    return [...groups.entries()].map(([groupLabel, items]) => ({
      label: groupLabel,
      options: items.map((o) => {
        const value = `${o.provider}/${o.model}`;
        return {
          value,
          disabled: Boolean(o.disabled),
          title: o.title || o.label,
          label: (
            <span className="inline-flex max-w-full items-center gap-1">
              <span className="truncate">{o.label}</span>
              {o.recommended ? (
                <Tag color="blue" className="m-0 shrink-0 !px-1 !text-[10px] !leading-[14px]">
                  推荐
                </Tag>
              ) : null}
            </span>
          ),
          rawLabel: o.label,
          recommended: Boolean(o.recommended),
        };
      }),
    }));
  }, [modelOptions]);

  const selectedModelOption = useMemo(() => {
    if (!modelSelection) return null;
    return (
      modelOptions.find(
        (o) => o.provider === modelSelection.provider && o.model === modelSelection.model,
      ) || null
    );
  }, [modelOptions, modelSelection]);

  const handleModelChange = (valueKey: string) => {
    if (!onModelSelectionChange) return;
    const [provider, ...rest] = valueKey.split('/');
    const model = rest.join('/');
    if (!provider || !model) return;
    const hit = modelOptions.find((o) => o.provider === provider && o.model === model);
    if (hit?.disabled) return;
    const efforts = Array.isArray(hit?.reasoningEfforts) ? hit!.reasoningEfforts! : [];
    const keep =
      modelSelection?.reasoningEffort && efforts.includes(modelSelection.reasoningEffort)
        ? modelSelection.reasoningEffort
        : efforts[0] || '';
    onModelSelectionChange({ provider, model, reasoningEffort: keep });
  };

  const handleEffortChange = (effort: string) => {
    if (!onModelSelectionChange || !modelSelection) return;
    onModelSelectionChange({ ...modelSelection, reasoningEffort: effort });
  };

  return (
    <div
      className="relative shrink-0 border-t border-zinc-900/5 bg-transparent p-4"
      onPaste={handlePaste}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={handleDrop}
    >
      {/* 拖拽上传提示遮罩 */}
      {dragActive && (
        <div className="pointer-events-none absolute inset-2 z-20 flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-zinc-900 bg-white/95 text-sm font-semibold text-zinc-900 backdrop-blur-sm">
          <UploadCloud className="h-4 w-4" />
          <span>松开即可上传文件或截图作为上下文附件</span>
        </div>
      )}

      {/* @工作区文件补全浮层 */}
      {fileSuggestions.length > 0 && (
        <div className="mb-2 max-h-48 overflow-y-auto rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-lg">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            引用工作区文件
          </div>
          {fileSuggestions.map((f) => (
            <button
              key={f.path}
              type="button"
              onClick={() => applyFileSuggestion(f.path)}
              className="flex w-full items-center gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs text-zinc-700 hover:bg-zinc-100"
            >
              <FileCode2 className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
              <span className="truncate font-mono">{f.path}</span>
            </button>
          ))}
        </div>
      )}

      {/* /快捷命令浮层 */}
      {slashSuggestions.length > 0 && (
        <div className="mb-2 rounded-2xl border border-zinc-200 bg-white p-1.5 shadow-lg">
          <div className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            快捷指令
          </div>
          {slashSuggestions.map((cmd) => (
            <button
              key={cmd.command}
              type="button"
              onClick={() => applySlashCommand(cmd)}
              className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-1.5 text-left text-xs hover:bg-zinc-100"
            >
              <span className="inline-flex items-center gap-1.5 font-mono font-semibold text-zinc-900">
                <Terminal className="h-3.5 w-3.5 text-zinc-500" />
                {cmd.command}
              </span>
              <span className="truncate text-zinc-500">{cmd.description}</span>
            </button>
          ))}
        </div>
      )}

      {/* 运行中待发送排队列表 */}
      {queuedMessages.length > 0 && (
        <div className="mb-2 space-y-1 rounded-2xl border border-amber-200/80 bg-amber-50/80 px-3 py-2">
          <div className="text-[11px] font-semibold text-amber-800">
            已排队 {queuedMessages.length} 条指令（当前回合结束后自动继续执行）
          </div>
          {queuedMessages.map((q) => (
            <div
              key={q.id}
              className="flex items-center justify-between gap-2 rounded-lg bg-white/85 px-2.5 py-1 text-xs text-zinc-700"
            >
              <span className="truncate">{q.content}</span>
              {onRemoveQueued && (
                <button
                  type="button"
                  onClick={() => onRemoveQueued(q.id)}
                  className="shrink-0 rounded-full p-0.5 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-800"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {pipelineMode != null && onPipelineModeChange ? (
        <div className="mb-2 rounded-2xl border border-zinc-200/80 bg-white/70 px-3 py-2">
          <AgentPipelineModePicker
            value={pipelineMode}
            onChange={onPipelineModeChange}
            disabled={Boolean(disabled || isRunning || isStopping)}
          />
        </div>
      ) : null}

      <div
        className={`wd-floating-sender rounded-2xl border bg-[#fafaf8] px-2 pt-2 pb-1 transition-all ${
          focused ? 'border-zinc-400 bg-white ring-4 ring-zinc-900/5' : 'border-zinc-200'
        }`}
      >
        {(contextBadges.length > 0 || attachments.length > 0) && (
          <div className="mb-2 flex flex-wrap items-center gap-1.5 px-2 pt-0.5">
            {contextBadges.map((b) => (
              <span
                key={b.key}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                  b.highlight
                    ? 'bg-zinc-900 text-white shadow-lg shadow-zinc-900/15'
                    : 'bg-white text-zinc-600 ring-1 ring-zinc-200'
                }`}
              >
                {b.highlight && <Sparkles className="h-2.5 w-2.5" />}
                <span className="max-w-[240px] truncate">{b.label}</span>
                {b.onRemove && (
                  <button
                    type="button"
                    onClick={b.onRemove}
                    className="ml-0.5 rounded-full p-0.5 hover:bg-white/20"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </span>
            ))}

            {attachments.map((att) => (
              <span
                key={att.relPath}
                className="inline-flex items-center gap-1.5 rounded-full bg-white px-2 py-0.5 text-[11px] font-medium text-zinc-700 ring-1 ring-zinc-200"
              >
                {att.previewUrl ? (
                  <img
                    src={att.previewUrl}
                    alt={att.name}
                    className="h-4 w-4 rounded-sm object-cover"
                  />
                ) : (
                  <Paperclip className="h-2.5 w-2.5" />
                )}
                <span className="max-w-[140px] truncate">{att.name}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.relPath)}
                  className="ml-0.5 rounded-full hover:bg-zinc-100"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          multiple
          className="hidden"
          onChange={(e) => {
            const list = Array.from(e.target.files || []);
            for (const f of list.slice(0, 6)) {
              void onUploadAttachment(f);
            }
            e.target.value = '';
          }}
        />

        <Sender
          value={value}
          onChange={onChange}
          loading={false}
          disabled={Boolean(disabled || isStopping)}
          placeholder={
            isStopping
              ? '正在停止当前回合并终止底层 Agent，请稍候…'
              : isRunning
                ? 'Agent 运行中：Enter 排队，或点下方插话图标立即纠偏…'
                : placeholder
          }
          autoSize={{ minRows: 1, maxRows: 8 }}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onSubmit={handlePrimarySubmit}
          actions={false}
          styles={{
            footer: {
              paddingInlineStart: 0,
              paddingInlineEnd: 0,
              paddingBlockEnd: 4,
            },
          }}
          footer={
            <div className="flex items-center justify-between gap-2 border-t border-zinc-200/80 pt-1.5">
              <div className="flex min-w-0 flex-1 items-center gap-0.5">
                <button
                  type="button"
                  title="上传文件或截图（也支持 Ctrl+V 直接粘贴截图 / 拖拽上传）"
                  disabled={uploadingAttachment || disabled || isStopping}
                  onClick={() => fileRef.current?.click()}
                  className={`${iconBtn} shrink-0 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900`}
                >
                  <Paperclip className="h-3.5 w-3.5" />
                </button>

                {modelOptions.length > 0 && modelSelection && onModelSelectionChange && (
                  <>
                    <Select
                      aria-label="选择模型"
                      size="small"
                      variant="borderless"
                      disabled={disabled || isStopping || isRunning}
                      value={`${modelSelection.provider}/${modelSelection.model}`}
                      onChange={handleModelChange}
                      options={modelSelectOptions}
                      popupMatchSelectWidth={360}
                      className="max-w-[220px] min-w-[120px] text-[11px] font-medium text-zinc-600 [&_.ant-select-selection-item]:!pr-5"
                      optionLabelProp="label"
                      optionRender={(option) => {
                        const data = (option?.data || {}) as {
                          title?: string;
                          rawLabel?: string;
                          recommended?: boolean;
                        };
                        const title = String(data.title || data.rawLabel || '');
                        return (
                          <Tooltip title={title} placement="right" mouseEnterDelay={0.25}>
                            <div className="flex min-w-0 items-center justify-between gap-2 py-0.5">
                              <span className="min-w-0 truncate text-[12px] text-zinc-800">
                                {String(data.rawLabel || '')}
                              </span>
                              {data.recommended ? (
                                <Tag
                                  color="blue"
                                  className="m-0 shrink-0 !px-1 !text-[10px] !leading-[14px]"
                                >
                                  推荐
                                </Tag>
                              ) : null}
                            </div>
                          </Tooltip>
                        );
                      }}
                      labelRender={() => (
                        <span className="inline-flex max-w-[200px] items-center gap-1">
                          <span className="truncate">
                            {selectedModelOption?.label || modelSelection.model}
                          </span>
                          {selectedModelOption?.recommended ? (
                            <Tag
                              color="blue"
                              className="m-0 shrink-0 !px-1 !text-[10px] !leading-[14px]"
                            >
                              推荐
                            </Tag>
                          ) : null}
                        </span>
                      )}
                    />
                    {currentEfforts.length > 0 && (
                      <Select
                        aria-label="思考等级"
                        size="small"
                        variant="borderless"
                        disabled={disabled || isStopping || isRunning}
                        value={
                          currentEfforts.includes(modelSelection.reasoningEffort)
                            ? modelSelection.reasoningEffort
                            : currentEfforts[0]
                        }
                        onChange={handleEffortChange}
                        className="max-w-[110px] min-w-[88px] text-[11px] font-medium text-zinc-600"
                        options={currentEfforts.map((eff) => ({
                          value: eff,
                          label: EFFORT_LABELS[eff] || eff,
                        }))}
                      />
                    )}
                  </>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {isRunning && hasInput && onSteerNow && (
                  <button
                    type="button"
                    disabled={isStopping}
                    title="立即插话：停止当前运行并立刻发送"
                    onClick={handleSteerNowClick}
                    className={`${iconBtn} bg-amber-50 text-amber-700 ring-1 ring-amber-200 hover:bg-amber-100`}
                  >
                    <CornerDownRight className="h-3.5 w-3.5" />
                  </button>
                )}
                {isRunning && hasInput && (
                  <button
                    type="button"
                    disabled={isStopping}
                    title="加入排队：当前回合完成后自动发送"
                    onClick={() => handlePrimarySubmit(value)}
                    className={`${iconBtn} bg-zinc-100 text-zinc-800 ring-1 ring-zinc-200 hover:bg-zinc-200`}
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                  </button>
                )}
                {isRunning ? (
                  <button
                    type="button"
                    disabled={isStopping}
                    title="停止当前构建回合"
                    onClick={onCancel}
                    className={`${iconBtn} bg-red-50 text-red-600 ring-1 ring-red-200 hover:bg-red-100`}
                  >
                    <Square className="h-3 w-3 fill-current" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!hasInput || disabled || isStopping}
                    title="发送"
                    onClick={() => handlePrimarySubmit(value)}
                    className={`${iconBtn} bg-zinc-900 text-white hover:bg-zinc-800`}
                  >
                    <SendHorizontal className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          }
        />
      </div>
    </div>
  );
}
