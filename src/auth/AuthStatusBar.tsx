import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { WorkbenchHost } from '../bridge/WorkbenchHost';
import type { BridgeContext } from '../bridge/types';

export type AuthStatusBarProps = {
  host: WorkbenchHost;
  /** 可选：绑定当前项目，刷新 context 时带上 */
  projectId?: string;
  className?: string;
  style?: CSSProperties;
  /** 开窗后轮询次数（默认 8 × 1.5s） */
  pollCount?: number;
  onError?: (message: string) => void;
};

type AuthSlice = {
  cmsOk: boolean;
  crmOk: boolean;
  cfOk: boolean;
  cmsUser?: string;
  crmUser?: string;
};

function sliceFromContext(ctx: BridgeContext | null | undefined): AuthSlice {
  return {
    cmsOk: Boolean(ctx?.cms?.loggedIn),
    crmOk: Boolean(ctx?.crm?.loggedIn),
    cfOk: Boolean(ctx?.cf?.authorized),
    cmsUser: ctx?.cms?.username || undefined,
    crmUser: ctx?.crm?.username || undefined,
  };
}

/**
 * CMS / CRM / CF 状态条：点击对应文字打开 Deploy 管理 WebView 或 CF 授权弹窗。
 */
export function AuthStatusBar({
  host,
  projectId,
  className,
  style,
  pollCount = 8,
  onError,
}: AuthStatusBarProps) {
  const [auth, setAuth] = useState<AuthSlice>({
    cmsOk: false,
    crmOk: false,
    cfOk: false,
  });
  const [busy, setBusy] = useState<string>('');
  const pollTimer = useRef<number | null>(null);

  const refresh = useCallback(async () => {
    const ctx = await host.getContext(projectId);
    setAuth(sliceFromContext(ctx));
    return ctx;
  }, [host, projectId]);

  useEffect(() => {
    void refresh().catch((err: unknown) => {
      onError?.(err instanceof Error ? err.message : String(err));
    });
  }, [refresh, onError]);

  useEffect(() => {
    return () => {
      if (pollTimer.current != null) window.clearInterval(pollTimer.current);
    };
  }, []);

  const startPoll = useCallback(() => {
    if (pollTimer.current != null) window.clearInterval(pollTimer.current);
    let left = pollCount;
    pollTimer.current = window.setInterval(() => {
      left -= 1;
      void refresh().catch(() => {});
      if (left <= 0 && pollTimer.current != null) {
        window.clearInterval(pollTimer.current);
        pollTimer.current = null;
      }
    }, 1500);
  }, [pollCount, refresh]);

  const runAction = useCallback(
    async (key: string, fn: () => Promise<void>) => {
      setBusy(key);
      try {
        await fn();
        startPoll();
        await refresh();
      } catch (err) {
        onError?.(err instanceof Error ? err.message : String(err));
      } finally {
        setBusy('');
      }
    },
    [onError, refresh, startPoll],
  );

  return (
    <div
      className={`ciz-wb-auth ${className || ''}`.trim()}
      style={style}
      role="group"
      aria-label="Deploy 鉴权状态"
    >
      <button
        type="button"
        className={`ciz-wb-auth-pill ${auth.cmsOk ? 'ok' : 'warn'}`}
        disabled={busy === 'cms'}
        title={auth.cmsOk ? '打开 CMS 管理后台' : '登录 CMS'}
        onClick={() => void runAction('cms', () => host.openCms())}
      >
        {auth.cmsOk
          ? `CMS 已登录${auth.cmsUser ? ` · ${auth.cmsUser}` : ''}`
          : 'CMS 未登录'}
      </button>
      <button
        type="button"
        className={`ciz-wb-auth-pill ${auth.crmOk ? 'ok' : 'warn'}`}
        disabled={busy === 'crm'}
        title={auth.crmOk ? '打开 CRM 管理后台' : '登录 CRM'}
        onClick={() => void runAction('crm', () => host.openCrm())}
      >
        {auth.crmOk
          ? `CRM 已登录${auth.crmUser ? ` · ${auth.crmUser}` : ''}`
          : 'CRM 未登录'}
      </button>
      <button
        type="button"
        className={`ciz-wb-auth-pill ${auth.cfOk ? 'ok' : 'warn'}`}
        disabled={busy === 'cf'}
        title="打开 Cloudflare 授权"
        onClick={() =>
          void runAction('cf', () => host.openCfAuth('工作台请求 Cloudflare 授权'))
        }
      >
        {auth.cfOk ? 'CF 已授权' : 'CF 未授权'}
      </button>
    </div>
  );
}
