import { Segmented, Tooltip } from 'antd';
import type { AgentPipelineMode } from './types';

const OPTIONS: Array<{ value: AgentPipelineMode; label: string; tip: string }> = [
  {
    value: 'auto',
    label: '自动',
    tip: '默认：由 Agent 根据本回合提示词判定完整或轻量执行深度',
  },
  {
    value: 'full',
    label: '完整',
    tip: '强制完整执行纪律；适合大改、重建或交付前自检',
  },
  {
    value: 'light',
    label: '轻量',
    tip: '强制轻量：只改目标、完成即停，禁止习惯性全套仪式',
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
  /** 显示「本回合：…」提示，默认 true */
  showHint?: boolean;
  className?: string;
}

/**
 * 平台通用执行链路选择器：默认「自动」；完整/轻量仅作专业覆盖。
 * 不包含任何业务门禁文案——由各宿主工具自行解释 full/light。
 */
export function AgentPipelineModePicker({
  value,
  onChange,
  disabled,
  showHint = true,
  className = '',
}: AgentPipelineModePickerProps) {
  const mode = normalizeAgentPipelineMode(value);
  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${className}`.trim()}
      role="group"
      aria-label="执行链路"
    >
      <span className="shrink-0 text-xs font-medium text-zinc-500">执行链路</span>
      <Segmented
        size="small"
        disabled={disabled}
        value={mode}
        onChange={(v) => onChange(normalizeAgentPipelineMode(v))}
        options={OPTIONS.map((o) => ({
          value: o.value,
          label: (
            <Tooltip title={o.tip} placement="top">
              <span className="inline-block px-0.5">{o.label}</span>
            </Tooltip>
          ),
        }))}
      />
      {showHint ? (
        <span className="text-xs text-zinc-400">本回合：{agentPipelineModeHint(mode)}</span>
      ) : null}
    </div>
  );
}
