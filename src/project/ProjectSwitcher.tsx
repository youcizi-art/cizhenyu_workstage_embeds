import { useEffect, useState, type CSSProperties } from 'react';
import type { ProjectSession } from './ProjectSession';
import type { ProjectSummary } from '../bridge/types';

export type ProjectSwitcherProps = {
  session: ProjectSession;
  /** 未选项目时的占位 */
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  style?: CSSProperties;
  /** 切换失败回调 */
  onError?: (message: string) => void;
};

/**
 * 项目切换触发器：必须经 ProjectSession.setProject，禁止只改本地 value。
 */
export function ProjectSwitcher({
  session,
  placeholder = '选择运营项目',
  disabled,
  className,
  style,
  onError,
}: ProjectSwitcherProps) {
  const [projects, setProjects] = useState<ProjectSummary[]>(
    () => session.getState().projects,
  );
  const [currentId, setCurrentId] = useState(() => session.getState().currentId);
  const [switching, setSwitching] = useState(() => session.getState().switching);

  useEffect(() => {
    return session.subscribe((st) => {
      setProjects(st.projects);
      setCurrentId(st.currentId);
      setSwitching(st.switching);
    });
  }, [session]);

  useEffect(() => {
    void session.refreshProjects().catch((err) => {
      onError?.(err instanceof Error ? err.message : String(err));
    });
  }, [session, onError]);

  const current = projects.find((p: ProjectSummary) => p.id === currentId);

  return (
    <div
      className={`ciz-wb-project ${className || ''}`.trim()}
      style={style}
      data-switching={switching ? '1' : '0'}
    >
      <label className="ciz-wb-project-label" htmlFor="ciz-wb-project-select">
        运营项目
      </label>
      {projects.length > 0 ? (
        <select
          id="ciz-wb-project-select"
          className="ciz-wb-project-select"
          value={currentId}
          disabled={disabled || switching}
          aria-label="切换运营项目"
          onChange={(e) => {
            const next = e.target.value;
            void session.setProject(next).catch((err) => {
              onError?.(err instanceof Error ? err.message : String(err));
            });
          }}
        >
          {!currentId ? <option value="">{placeholder}</option> : null}
          {projects.map((p: ProjectSummary) => (
            <option key={p.id} value={p.id}>
              {p.name || p.displayName || p.folderName || p.id}
            </option>
          ))}
        </select>
      ) : (
        <div className="ciz-wb-project-empty">{placeholder}</div>
      )}
      {current?.siteUrl || current?.siteKey || current?.path ? (
        <div className="ciz-wb-project-meta">
          {current.siteUrl || current.siteKey || current.path}
        </div>
      ) : null}
      {switching ? <div className="ciz-wb-project-busy">正在切换项目…</div> : null}
    </div>
  );
}
