import type { CSSProperties, ReactNode } from 'react';
import { AuthStatusBar } from '../auth/AuthStatusBar';
import type { WorkbenchHost } from '../bridge/WorkbenchHost';
import type { ProjectSession } from '../project/ProjectSession';
import { ProjectSwitcher } from '../project/ProjectSwitcher';

export type WorkbenchChromeProps = {
  host: WorkbenchHost;
  session: ProjectSession;
  /** 额外左侧状态（如 bridge 连接 pill） */
  leading?: ReactNode;
  /** 额外右侧（如 running jobs） */
  trailing?: ReactNode;
  className?: string;
  style?: CSSProperties;
  showProjectSwitcher?: boolean;
  onError?: (message: string) => void;
};

/**
 * 推荐顶栏组合：可选 ProjectSwitcher + AuthStatusBar。
 */
export function WorkbenchChrome({
  host,
  session,
  leading,
  trailing,
  className,
  style,
  showProjectSwitcher = false,
  onError,
}: WorkbenchChromeProps) {
  const projectId = session.getState().currentId;

  return (
    <header
      className={`ciz-wb-chrome ${className || ''}`.trim()}
      style={style}
    >
      <div className="ciz-wb-chrome-left">
        {leading}
        <AuthStatusBar host={host} projectId={projectId} onError={onError} />
        {showProjectSwitcher ? (
          <ProjectSwitcher session={session} onError={onError} />
        ) : null}
      </div>
      {trailing ? <div className="ciz-wb-chrome-right">{trailing}</div> : null}
    </header>
  );
}
