import { Dropdown, Tooltip } from 'antd';
import { Check, GitBranch, Layers, Zap } from 'lucide-react';
import type { AgentPipelineMode } from './types';

const OPTIONS: Array<{
  value: AgentPipelineMode;
  label: string;
  tip: string;
  Icon: typeof GitBranch;
}> = [
  {
    value: 'auto',
    label: '自动',
    tip: '默认：由 Agent 根据本回合提示词判定完整或轻量执行深度',
    Icon: GitBranch,
  },
  {
    value: 'full',
    label: '完整',
    tip: '强制完整执行纪律；适合大改、重建或交付前自检',
    Icon: Layers,
  },
  {
    value: 'light',
    label: '轻量',
    tip: '强制轻量：只改目标、完成即停，禁止习惯性全套仪式',
    Icon: Zap,
  },
];

export function normalizeAgentPipelineMode(raw: unknown): AgentPipelineMode {
  const m = String(raw || '')
    .trim()
    .toLowerCase();
  if (m === 'full' || m === 'light' || m === 'auto') return m;
  return 'auto';
}

export function agentPipelineModeHint(mode: AgentPipelineMode): string {
  if (mode === 'full') return '完整（用户指定）';
  if (mode === 'light') return '轻量（用户指定）';
  return '自动（Agent 判定）';
}

export interface AgentPipelineModePickerProps {
  value: AgentPipelineMode;
  onChange: (next: AgentPipelineMode) => void;
  disabled?: boolean;
  /** @deprecated 现统一为图标下拉；保留字段以免破坏调用方 */
  variant?: 'compact' | 'bar' | 'icon';
  showHint?: boolean;
  className?: string;
}

const iconBtnBase =
  'inline-flex h-6 w-6 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40';

/**
 * 平台通用执行链路：图标按钮，悬停提示「执行链路」，点击下拉选自动/完整/轻量。
 */
export function AgentPipelineModePicker({
  value,
  onChange,
  disabled,
  className = '',
}: AgentPipelineModePickerProps) {
  const mode = normalizeAgentPipelineMode(value);
  const current = OPTIONS.find((o) => o.value === mode) || OPTIONS[0];
  const CurrentIcon = current.Icon;

  return (
    <Dropdown
      trigger={['click']}
      disabled={disabled}
      placement="topLeft"
      menu={{
        selectable: true,
        selectedKeys: [mode],
        onClick: ({ key }) => onChange(normalizeAgentPipelineMode(key)),
        items: OPTIONS.map((o) => ({
          key: o.value,
          label: (
            <div className="flex min-w-[168px] items-start gap-2 py-0.5">
              <o.Icon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-medium text-zinc-800">{o.label}</span>
                  {o.value === mode ? <Check className="h-3 w-3 shrink-0 text-zinc-900" /> : null}
                </div>
                <div className="mt-0.5 text-[10px] leading-snug text-zinc-400">{o.tip}</div>
              </div>
            </div>
          ),
        })),
      }}
    >
      <Tooltip title="执行链路" placement="top">
        <button
          type="button"
          aria-label={`执行链路：${current.label}`}
          disabled={disabled}
          className={`${iconBtnBase} ${
            mode === 'auto'
              ? 'text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900'
              : 'bg-zinc-900/5 text-zinc-900 ring-1 ring-zinc-200 hover:bg-zinc-100'
          } ${className}`.trim()}
        >
          <CurrentIcon className="h-3.5 w-3.5" />
        </button>
      </Tooltip>
    </Dropdown>
  );
}
