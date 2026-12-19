import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgentModelOption, AgentModelSelection } from './types';

/** 顶栏 / 壳层广播的模型目录变更事件（与 Deploy WorkbenchShell 约定一致） */
export const AGENT_MODELS_CHANGED_EVENT = 'cizhenyu:agent-models-changed';
export const AGENT_MODELS_BROADCAST_CHANNEL = 'cizhenyu-agent-models';

export type AgentModelCatalogFetchResult = {
  options: AgentModelOption[];
  selection: AgentModelSelection | null;
};

export type UseAgentModelCatalogOptions = {
  /** 当前 Agent 引擎；用于过滤广播中的 agentId */
  agentId: string;
  /** 回合是否在跑：运行中挂起刷新，结束后补刷 */
  isRunning?: boolean;
  /**
   * 由宿主拉取并扁平化目录（HTTP 路径 / 默认思考档属工具域）。
   * 返回空 options 表示目录不可用。
   */
  fetchCatalog: (agentId: string) => Promise<AgentModelCatalogFetchResult>;
  /** 是否启用监听与首次加载；默认 true */
  enabled?: boolean;
  /** 独立工具窗回焦时是否空闲补刷；默认 true */
  refreshOnFocus?: boolean;
};

function mergeSelection(
  prev: AgentModelSelection | null,
  options: AgentModelOption[],
  next: AgentModelSelection | null,
): AgentModelSelection | null {
  if (!next) return null;
  if (
    prev &&
    options.some((o) => o.provider === prev.provider && o.model === prev.model)
  ) {
    const hit = options.find((o) => o.provider === prev.provider && o.model === prev.model);
    const efforts = hit?.reasoningEfforts || [];
    return {
      ...prev,
      reasoningEffort: efforts.includes(prev.reasoningEffort)
        ? prev.reasoningEffort
        : next.reasoningEffort,
    };
  }
  return next;
}

/**
 * 平台通用：Agent 输入区模型目录状态 + 顶栏接入变更刷新协议。
 * 宿主只负责 fetchCatalog；事件监听 / 挂起 / 回焦补刷由本 hook 统一处理。
 */
export function useAgentModelCatalog({
  agentId,
  isRunning = false,
  fetchCatalog,
  enabled = true,
  refreshOnFocus = true,
}: UseAgentModelCatalogOptions) {
  const [modelOptions, setModelOptions] = useState<AgentModelOption[]>([]);
  const [modelSelection, setModelSelection] = useState<AgentModelSelection | null>(null);
  const [loading, setLoading] = useState(false);

  const runningRef = useRef(isRunning);
  runningRef.current = isRunning;
  const pendingRefreshRef = useRef(false);
  const prevRunningRef = useRef(isRunning);
  const fetchRef = useRef(fetchCatalog);
  fetchRef.current = fetchCatalog;
  const agentIdRef = useRef(agentId);
  agentIdRef.current = agentId;

  const refresh = useCallback(async () => {
    const id = String(agentIdRef.current || '').trim() || 'dsh_agent';
    setLoading(true);
    try {
      const { options, selection } = await fetchRef.current(id);
      setModelOptions(options);
      setModelSelection((prev) => mergeSelection(prev, options, selection));
    } catch {
      setModelOptions([]);
      setModelSelection(null);
    } finally {
      setLoading(false);
    }
  }, []);

  // 首次 / agentId 切换
  useEffect(() => {
    if (!enabled) return;
    void refresh();
  }, [enabled, agentId, refresh]);

  // 顶栏变更：postMessage + BroadcastChannel；运行中挂起
  useEffect(() => {
    if (!enabled) return;

    const onChanged = (data: { type?: string; agentId?: string }) => {
      if (data?.type !== AGENT_MODELS_CHANGED_EVENT) return;
      const eventAgent = typeof data.agentId === 'string' ? data.agentId.trim() : '';
      const current = String(agentIdRef.current || '').trim() || 'dsh_agent';
      if (eventAgent && eventAgent !== current) return;
      if (runningRef.current) {
        pendingRefreshRef.current = true;
        return;
      }
      void refresh();
    };

    const onMsg = (evt: MessageEvent) => {
      if (!evt.data || typeof evt.data !== 'object') return;
      onChanged(evt.data as { type?: string; agentId?: string });
    };

    window.addEventListener('message', onMsg);
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel(AGENT_MODELS_BROADCAST_CHANNEL);
      channel.addEventListener('message', onMsg);
    } catch {
      channel = null;
    }

    let focusTimer: number | null = null;
    const onFocus = () => {
      if (!refreshOnFocus || runningRef.current) return;
      if (focusTimer != null) window.clearTimeout(focusTimer);
      focusTimer = window.setTimeout(() => {
        if (!runningRef.current) void refresh();
      }, 400);
    };
    if (refreshOnFocus) window.addEventListener('focus', onFocus);

    return () => {
      window.removeEventListener('message', onMsg);
      if (refreshOnFocus) window.removeEventListener('focus', onFocus);
      if (focusTimer != null) window.clearTimeout(focusTimer);
      channel?.removeEventListener('message', onMsg);
      channel?.close();
    };
  }, [enabled, refresh, refreshOnFocus]);

  // 回合结束：补刷挂起的目录变更
  useEffect(() => {
    if (!enabled) return;
    const wasRunning = prevRunningRef.current;
    prevRunningRef.current = isRunning;
    if (wasRunning && !isRunning && pendingRefreshRef.current) {
      pendingRefreshRef.current = false;
      void refresh();
    }
  }, [enabled, isRunning, refresh]);

  return {
    modelOptions,
    modelSelection,
    setModelSelection,
    loading,
    refresh,
  };
}
