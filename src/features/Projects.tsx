import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { ArrowUpRight, Folder, FolderOpen, Plus, X } from 'lucide-react';
import { desktop, displayPath, errorCode } from '../backend';
import type { Project } from '../backend';
import type { Language, Text } from '../i18n';
import { ErrorNotice } from '../components/ui';

export interface ProjectActionsProps {
  t: Text;
  available: boolean;
  onCreate: () => void;
  onOpen: () => void;
}

export function ProjectActions({ t, available, onCreate, onOpen }: ProjectActionsProps) {
  return <div className="project-actions">
    <button className="button button-primary" disabled={!available} onClick={onCreate}
      title={!desktop ? t.webProjects : undefined}><Plus size={17} />{t.createProject}</button>
    <button className="button button-secondary" disabled={!available} onClick={onOpen}
      title={!desktop ? t.webProjects : undefined}><FolderOpen size={17} />{t.openProject}</button>
  </div>;
}

interface ProjectListProps {
  projects: Project[];
  active?: Project;
  language: Language;
  t: Text;
  disabled: boolean;
  openRecent: (id: number) => void;
  compact?: boolean;
}

export function ProjectList({ projects, active, language, t, disabled, openRecent, compact }: ProjectListProps) {
  if (!projects.length) return <div className={'project-empty ' + (compact ? 'compact' : '')}>
    <span className="empty-folder"><FolderOpen size={22} strokeWidth={1.6} /></span>
    <div><h3>{t.noProjects}</h3><p>{desktop ? t.firstProject : t.webProjects}</p></div>
  </div>;

  return <ul className="project-list">
    {projects.map(project => <li key={project.id}>
      <button className="project-row" disabled={disabled} onClick={() => openRecent(project.id)}>
        <span className="tile-icon violet"><Folder size={17} /></span>
        <span className="project-info">
          <strong>{project.name}</strong>
          <span title={displayPath(project.path)}>{displayPath(project.path)}</span>
        </span>
        {project.id === active?.id && <span className="project-active">{t.active}</span>}
        {!compact && <time dateTime={new Date(project.openedAt).toISOString()} title={t.openedOn}>
          {new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(project.openedAt)}
        </time>}
        <ArrowUpRight size={16} className="row-arrow" />
      </button>
    </li>)}
  </ul>;
}

export function ProjectsPage(props: ProjectListProps & ProjectActionsProps) {
  return <div className="page-wrap">
    <header className="page-heading heading-actions">
      <div><h1>{props.t.projects}</h1><p>{props.t.projectSubtitle}</p></div>
      <ProjectActions {...props} />
    </header>
    <section className="panel projects-page-panel">
      <h2>{props.t.recent}</h2>
      <ProjectList {...props} />
    </section>
  </div>;
}

export function CreateProjectDialog({ t, close, create }: {
  t: Text; close: () => void; create: (name: string) => Promise<boolean>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [name, setName] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<ReturnType<typeof errorCode>>();

  useEffect(() => {
    const element = dialog.current;
    element?.showModal();
    return () => element?.close();
  }, []);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (pending || !name.trim()) return;
    setError(undefined);
    setPending(true);
    try {
      if (await create(name.trim())) close();
    } catch (reason) {
      setError(errorCode(reason));
    } finally {
      setPending(false);
    }
  }

  return <dialog ref={dialog} className="creation-dialog" aria-labelledby="create-title" onCancel={event => {
    event.preventDefault();
    if (!pending) close();
  }}>
    <form onSubmit={submit}>
      <div className="dialog-heading">
        <h2 id="create-title">{t.createProject}</h2>
        <button type="button" className="icon-button" aria-label={t.close} disabled={pending} onClick={close}><X size={17} /></button>
      </div>
      <label htmlFor="project-name">{t.projectName}</label>
      <input id="project-name" value={name} onChange={event => setName(event.currentTarget.value)}
        placeholder={t.projectNamePlaceholder} autoFocus required maxLength={80}
        disabled={pending} aria-describedby="project-name-hint" />
      <p className="muted" id="project-name-hint">{t.projectNameHint}</p>
      {error && <ErrorNotice code={error} t={t} />}
      <div className="dialog-actions">
        <button type="button" className="button button-subtle" disabled={pending} onClick={close}>{t.cancel}</button>
        <button className="button button-primary" disabled={pending || !name.trim()}>
          <FolderOpen size={16} />{pending ? t.working : t.selectFolder}
        </button>
      </div>
    </form>
  </dialog>;
}
