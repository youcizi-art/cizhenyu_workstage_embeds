import { useMemo, useState } from 'react';
import { Popover, Switch, Tooltip } from 'antd';
import { Brain } from 'lucide-react';

export function isAgentThinkingOn(effort: string | undefined | null): boolean {
  const e = String(effort || '')
    .trim()
    .toLowerCase();
  return Boolean(e) && e !== 'off';
}

/** 开启时优先档位 */
export function resolveThinkingOnEffort(efforts: string[]): string {
  const list = efforts.map((e) => String(e || '').trim()).filter(Boolean);
  for (const pref of ['medium', 'high', 'low', 'max']) {
    if (list.includes(pref)) return pref;
  }
  const nonOff = list.find((e) => e !== 'off');
  return nonOff || list[0] || 'medium';
}

export function resolveThinkingOffEffort(efforts: string[]): string {
  const list = efforts.map((e) => String(e || '').trim()).filter(Boolean);
  if (list.includes('off')) return 'off';
  return '';
}

export interface AgentThinkingToggleProps {
  /** 当前思考档（off / low / medium / high / max …） */
  value: string;
  /** 当前模型可用档位；空数组则不渲染 */
  efforts: string[];
  onChange: (nextEffort: string) => void;
  disabled?: boolean;
  className?: string;
}

const iconBtnBase =
  'inline-flex h-6 w-6 items-center justify-center rounded-full transition disabled:cursor-not-allowed disabled:opacity-40';

/**
 * 思考模式图标：悬停提示当前开/关；点击弹出 Switch。
 * 开启与关闭使用不同图标颜色。
 */
export function AgentThinkingToggle({
  value,
  efforts,
  onChange,
  disabled,
  className = '',
}: AgentThinkingToggleProps) {
  const [open, setOpen] = useState(false);
  const list = useMemo(
    () => (Array.isArray(efforts) ? efforts.map((e) => String(e || '').trim()).filter(Boolean) : []),
    [efforts],
  );
  if (!list.length) return null;

  const on = isAgentThinkingOn(value);
  const tip = on ? '思考模式：已开启' : '思考模式：已关闭';

  const panel = (
    <div className="flex min-w-[148px] items-center justify-between gap-3 px-0.5 py-0.5">
      <div className="min-w-0">
        <div className="text-[12px] font-medium text-zinc-800">思考模式</div>
        <div className="text-[10px] leading-snug text-zinc-400">{on ? '已开启' : '已关闭'}</div>
      </div>
      <Switch
        size="small"
        checked={on}
        disabled={disabled}
        onChange={(checked) => {
          onChange(checked ? resolveThinkingOnEffort(list) : resolveThinkingOffEffort(list));
        }}
      />
    </div>
  );

  return (
    <Popover
      trigger="click"
      open={disabled ? false : open}
      onOpenChange={(next) => {
        if (!disabled) setOpen(next);
      }}
      placement="topLeft"
      content={panel}
      arrow={false}
    >
      <Tooltip title={tip} placement="top">
        <button
          type="button"
          aria-label={tip}
          aria-pressed={on}
          disabled={disabled}
          className={`${iconBtnBase} ${
            on
              ? 'bg-amber-50 text-amber-600 ring-1 ring-amber-200 hover:bg-amber-100'
              : 'text-zinc-400 hover:bg-zinc-100 hover:text-zinc-600'
          } ${className}`.trim()}
        >
          <Brain className="h-3.5 w-3.5" />
        </button>
      </Tooltip>
    </Popover>
  );
}
