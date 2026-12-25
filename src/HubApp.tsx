import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { STUDIO_PROJECTS } from './registry';

function resolveInitialProjectId(): string {
  if (typeof window !== 'undefined') {
    const hash = window.location.hash.replace('#', '').trim();
    if (STUDIO_PROJECTS.some((p) => p.id === hash)) {
      return hash;
    }
  }
  return STUDIO_PROJECTS[0].id;
}

export const HubApp: React.FC = () => {
  const [activeId, setActiveId] = useState<string>(resolveInitialProjectId);

  const activeEntry = useMemo(
    () => STUDIO_PROJECTS.find((p) => p.id === activeId) ?? STUDIO_PROJECTS[0],
    [activeId]
  );

  const ActiveProjectApp = useMemo(
    () => React.lazy(activeEntry.loader),
    [activeEntry]
  );

  useEffect(() => {
    const onHashChange = () => {
      const next = window.location.hash.replace('#', '').trim();
      if (STUDIO_PROJECTS.some((p) => p.id === next)) {
        setActiveId(next);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const selectProject = (id: string) => {
    setActiveId(id);
    if (typeof window !== 'undefined') {
      window.history.replaceState(null, '', `#${id}`);
    }
  };

  return (
    <div className="hub-shell">
      <header className="hub-bar" aria-label="CAD Studio Project Switcher">
        <div className="hub-brand">
          <span className="hub-brand-dot" />
          <span>CAD Studio Hub</span>
        </div>

        <nav className="hub-project-tabs" role="tablist" aria-label="Independent CAD Projects">
          {STUDIO_PROJECTS.map((proj) => (
            <button
              key={proj.id}
              type="button"
              role="tab"
              aria-selected={proj.id === activeEntry.id}
              className={`hub-project-btn ${proj.id === activeEntry.id ? 'active' : ''}`}
              onClick={() => selectProject(proj.id)}
              title={proj.tagline}
            >
              <span>{proj.name}</span>
              <span className="hub-project-tag">{proj.tag}</span>
            </button>
          ))}
        </nav>

        <div className="hub-project-meta" title={activeEntry.tagline}>
          {activeEntry.directory}/
        </div>
      </header>

      <div className="hub-stage">
        <Suspense fallback={<div className="hub-loading">Loading {activeEntry.name}...</div>}>
          <ActiveProjectApp key={activeEntry.id} />
        </Suspense>
      </div>
    </div>
  );
};

export default HubApp;
