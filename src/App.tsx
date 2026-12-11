import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { Box, Check, ChevronRight, Globe2, HardDrive, Monitor } from 'lucide-react';
import { backend, defaults, desktop, errorCode } from './backend';
import type { ErrorCode, Project, Settings } from './backend';
import { ResizeHandle, usePanelSize } from './components/ResizeHandle';
import { ErrorNotice } from './components/ui';
import { messages } from './i18n';
import type { Text } from './i18n';
import { currentPage, futureModules, navigation, navGroups } from './navigation';
import type { Page } from './navigation';
import { FutureModule, Overview } from './features/Overview';
import { CreateProjectDialog, ProjectsPage } from './features/Projects';
import { SettingsPage } from './features/Settings';
import { Workspace } from './features/Workspace';

function Sidebar({ page, t, ready }: { page: Page; t: Text; ready: boolean }) {
  function item(id: Page) {
    const Icon = navigation[id].icon;
    return <a key={id} href={'#' + id} className="nav-item" title={t[id]} aria-current={page === id ? 'page' : undefined}>
      <Icon aria-hidden="true" size={17} strokeWidth={1.75} /><span>{t[id]}</span>
    </a>;
  }

  return <aside className="sidebar">
    <a className="brand" href="#home" aria-label="AuraIA">
      <span className="brand-mark"><Box size={22} strokeWidth={1.9} /></span>
      <span className="brand-wordmark">Aura<span>IA</span></span>
    </a>
    <nav className="main-nav" aria-label={t.mainNav}>
      <div className="nav-scroll">
        {navGroups.map(group => <div className="nav-group" key={group.title}>
          <p className="nav-title">{t[group.title]}</p>
          {group.pages.map(item)}
        </div>)}
      </div>
      <div className="sidebar-bottom">
        {item('settings')}
        <div className="sidebar-status" title={desktop && ready ? t.localStorage : t.webPreview}>
          <HardDrive size={14} aria-hidden="true" />
          <span>{desktop ? t.localStorage : t.webPreview}</span>
        </div>
      </div>
    </nav>
  </aside>;
}

export function App() {
  const [page, setPage] = useState(currentPage);
  const [settings, setSettings] = useState(defaults);
  const [projects, setProjects] = useState<Project[]>([]);
  const [active, setActive] = useState<Project>();
  const [ready, setReady] = useState(false);
  const [bootstrapVersion, setBootstrapVersion] = useState(0);
  const [bootError, setBootError] = useState<ErrorCode>();
  const [error, setError] = useState<ErrorCode>();
  const [saved, setSaved] = useState(false);
  const [projectPending, setProjectPending] = useState(false);
  const [settingsPending, setSettingsPending] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = usePanelSize(234, 194, 282);
  const main = useRef<HTMLElement>(null);
  const t = messages[settings.language];

  useEffect(() => {
    const update = () => setPage(currentPage());
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);

  useEffect(() => { main.current?.scrollTo(0, 0); }, [page]);

  useEffect(() => {
    let cancelled = false;
    setBootError(undefined);
    backend.bootstrap().then(data => {
      if (cancelled) return;
      setReady(true);
      setSettings(data.settings);
      setProjects(data.projects);
    }).catch(reason => {
      if (!cancelled) setBootError(errorCode(reason));
    });
    return () => { cancelled = true; };
  }, [bootstrapVersion]);

  useEffect(() => {
    const query = matchMedia('(prefers-color-scheme: dark)');
    const update = () => {
      document.documentElement.dataset.theme = settings.theme === 'system'
        ? (query.matches ? 'dark' : 'light') : settings.theme;
    };
    document.documentElement.lang = settings.language;
    update();
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, [settings]);

  useEffect(() => {
    if (!saved) return;
    const timeout = window.setTimeout(() => setSaved(false), 3500);
    return () => window.clearTimeout(timeout);
  }, [saved]);

  async function save(next: Settings) {
    if (!ready || settingsPending) return false;
    setError(undefined);
    setSaved(false);
    setSettingsPending(true);
    try {
      setSettings(await backend.saveSettings(next));
      setSaved(true);
      return true;
    } catch (reason) {
      setError(errorCode(reason));
      return false;
    } finally {
      setSettingsPending(false);
    }
  }

  async function open(action: () => Promise<Project | null>, inDialog = false) {
    if (!ready || !desktop || projectPending) return false;
    setProjectPending(true);
    setError(undefined);
    try {
      const project = await action();
      if (!project) return false;
      setActive(project);
      setProjects(previous => [project, ...previous.filter(item => item.id !== project.id)].slice(0, 100));
      location.hash = 'workspace';
      return true;
    } catch (reason) {
      if (inDialog) throw reason;
      setError(errorCode(reason));
      return false;
    } finally {
      setProjectPending(false);
    }
  }

  const projectProps = {
    t, language: settings.language, projects, active,
    available: desktop && ready && !projectPending,
    onCreate: () => setDialogOpen(true),
    onOpen: () => { void open(backend.openProject); },
    openRecent: (id: number) => { void open(() => backend.openRecent(id)); },
  };

  let content;
  switch (page) {
    case 'home':
      content = <Overview {...projectProps} />;
      break;
    case 'projects':
      content = <ProjectsPage {...projectProps} disabled={!projectProps.available} />;
      break;
    case 'workspace':
      content = <Workspace active={active} t={t} key={active?.id ?? 'empty'} />;
      break;
    case 'settings':
      content = <SettingsPage t={t} settings={settings} save={save} key={settings.language + settings.theme}
        pending={!ready || settingsPending} />;
      break;
    default:
      if (page in futureModules) content = <FutureModule page={page} t={t} />;
  }

  return <div className="app-shell" style={{ '--sidebar-width': sidebarWidth + 'px' } as CSSProperties}>
    <Sidebar page={page} t={t} ready={ready} />
    <ResizeHandle label={t.resizeSidebar} orientation="vertical" min={194} max={282} size={sidebarWidth} onResize={setSidebarWidth} />
    <div className="app-body">
      <header className="topbar">
        <div className="breadcrumbs">
          <span>{t.workGroup}</span><ChevronRight size={13} aria-hidden="true" /><strong>{t[page]}</strong>
        </div>
        <div className="topbar-actions">
          <span className="window-mode"><Monitor size={14} />{desktop ? t.localMode : t.webPreview}</span>
          <button className="language-toggle" title={t.switchLanguage} aria-label={t.switchLanguage}
            disabled={!ready || settingsPending}
            onClick={() => { void save({ ...settings, language: settings.language === 'fr' ? 'en' : 'fr' }); }}>
            <Globe2 size={15} />{settings.language.toUpperCase()}
          </button>
        </div>
      </header>
      <main className="main-scroll" ref={main}>
        {(bootError || error) && <div className="top-notice">
          {bootError
            ? <ErrorNotice code={bootError} t={t} retry={() => setBootstrapVersion(value => value + 1)} />
            : error && <ErrorNotice code={error} t={t} dismiss={() => setError(undefined)} />}
        </div>}
        {content}
      </main>
    </div>
    {saved && <div className="toast" role="status"><Check size={17} />{t.saved}</div>}
    {dialogOpen && <CreateProjectDialog t={t} close={() => setDialogOpen(false)}
      create={name => open(() => backend.createProject(name), true)} />}
  </div>;
}
