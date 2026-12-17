import type { WorkbenchHost } from '../bridge/WorkbenchHost';
import type { ProjectSessionSnapshot, ProjectSummary } from '../bridge/types';

export type ProjectSessionListener = (state: ProjectSessionState) => void;

export type ProjectSessionState = {
  currentId: string;
  sessionEpoch: number;
  switching: boolean;
  snapshot: ProjectSessionSnapshot | null;
  projects: ProjectSummary[];
  error: string | null;
};

export type ProjectSessionOptions = {
  host: WorkbenchHost;
  /** 初始 projectId（通常来自 URL ?projectId=） */
  initialProjectId?: string;
  /**
   * Guard：返回 false / 抛错则取消切换。
   * 默认：无阻塞直接通过。
   */
  onBeforeSwitch?: (fromId: string, toId: string) => boolean | Promise<boolean>;
  /** 是否同步 ?projectId= 到地址栏（默认 true） */
  syncUrl?: boolean;
  /** Invalidate 钩子：清空页面草稿 / 定时器等 */
  onInvalidate?: (fromId: string, toId: string, epoch: number) => void;
};

function syncProjectIdToUrl(projectId: string) {
  if (typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  if (projectId) url.searchParams.set('projectId', projectId);
  else url.searchParams.delete('projectId');
  window.history.replaceState({}, '', url.toString());
}

/**
 * 项目硬上下文：真正换项目必须走 setProject（五步流水线）。
 */
export function createProjectSession(options: ProjectSessionOptions) {
  const {
    host,
    initialProjectId = '',
    onBeforeSwitch,
    syncUrl = true,
    onInvalidate,
  } = options;

  let state: ProjectSessionState = {
    currentId: String(initialProjectId || '').trim(),
    sessionEpoch: 0,
    switching: false,
    snapshot: null,
    projects: [],
    error: null,
  };

  const listeners = new Set<ProjectSessionListener>();

  const emit = () => {
    for (const fn of listeners) fn(state);
  };

  const setState = (patch: Partial<ProjectSessionState>) => {
    state = { ...state, ...patch };
    emit();
  };

  const subscribe = (fn: ProjectSessionListener) => {
    listeners.add(fn);
    fn(state);
    return () => {
      listeners.delete(fn);
    };
  };

  const refreshProjects = async () => {
    const projects = await host.listProjects();
    setState({ projects });
    return projects;
  };

  /**
   * Guard → Commit → Invalidate → Load → Bind
   */
  const setProject = async (nextProjectId: string) => {
    const toId = String(nextProjectId || '').trim();
    const fromId = state.currentId;
    if (toId === fromId && state.snapshot && state.snapshot.projectId === toId) {
      return state.snapshot;
    }

    if (onBeforeSwitch) {
      const ok = await onBeforeSwitch(fromId, toId);
      if (!ok) return state.snapshot;
    }

    setState({ switching: true, error: null });

    try {
      // Commit
      setState({ currentId: toId });
      if (syncUrl) syncProjectIdToUrl(toId);

      // Invalidate
      const nextEpoch = state.sessionEpoch + 1;
      setState({ sessionEpoch: nextEpoch, snapshot: null });
      onInvalidate?.(fromId, toId, nextEpoch);

      // Load
      if (!toId) {
        setState({
          switching: false,
          snapshot: null,
        });
        return null;
      }

      const snapshot = await host.loadProjectSession(toId);
      const boundId = String(snapshot.projectId || toId).trim();

      // Bind
      setState({
        currentId: boundId,
        snapshot,
        switching: false,
        error: null,
      });
      if (syncUrl && boundId !== toId) syncProjectIdToUrl(boundId);

      return snapshot;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      setState({ switching: false, error: message });
      throw err;
    }
  };

  const getState = () => state;

  return {
    subscribe,
    getState,
    refreshProjects,
    setProject,
    get currentId() {
      return state.currentId;
    },
    get sessionEpoch() {
      return state.sessionEpoch;
    },
  };
}

export type ProjectSession = ReturnType<typeof createProjectSession>;
