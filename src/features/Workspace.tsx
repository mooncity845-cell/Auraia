import { useEffect, useRef, useState } from 'react';
import type { CSSProperties, FormEvent } from 'react';
import {
  Activity, ArrowLeft, ArrowUpRight, ChevronRight, FileText, Folder, FolderOpen,
  LockKeyhole, MessageSquare, RefreshCw, SquareTerminal, Trash2, X,
} from 'lucide-react';
import { backend, desktop, errorCode } from '../backend';
import type { DirectoryListing, ErrorCode, FilePreview, Project } from '../backend';
import { ResizeHandle, usePanelSize } from '../components/ResizeHandle';
import { ErrorNotice, Status } from '../components/ui';
import type { Text } from '../i18n';

interface FilesState {
  listing?: DirectoryListing;
  error?: ErrorCode;
}

function Explorer({ project, t, openFile }: {
  project?: Project; t: Text; openFile: (path: string) => void;
}) {
  const [path, setPath] = useState('');
  const [version, setVersion] = useState(0);
  const [state, setState] = useState<FilesState>({});
  const refresh = () => setVersion(value => value + 1);
  const parent = path.split('/').slice(0, -1).join('/');

  useEffect(() => {
    if (!project) return;
    let cancelled = false;
    setState({});
    backend.listFiles(project.id, path)
      .then(listing => { if (!cancelled) setState({ listing }); })
      .catch(error => { if (!cancelled) setState({ error: errorCode(error) }); });
    return () => { cancelled = true; };
  }, [path, project, version]);

  return <section className="workspace-pane explorer" aria-label={t.explorer}>
    <div className="pane-heading"><FolderOpen size={16} /><h2>{t.explorer}</h2>
      <button className="icon-button" disabled={!project} onClick={refresh} aria-label={t.refresh}><RefreshCw size={14} /></button>
    </div>
    {!project ? <p className="pane-message">{desktop ? t.workspaceNoProject : t.webProjects}</p> : <>
      <div className="file-location">
        {path && <button className="icon-button" aria-label={t.parent} onClick={() => setPath(parent)}>
          <ArrowLeft size={15} /></button>}
        <span title={'/' + path}>{path ? '/' + path : t.root}</span>
      </div>
      <div className="pane-scroll">
        {state.error && <ErrorNotice code={state.error} t={t} retry={refresh} />}
        {!state.error && !state.listing && <p className="pane-message" role="status">{t.working}</p>}
        {state.listing?.entries.length === 0 && <p className="pane-message">{t.emptyDirectory}</p>}
        {state.listing?.path === path && <ul className="file-list">
          {state.listing.entries.map(entry => {
            const Icon = entry.kind === 'directory' ? Folder : entry.kind === 'file' ? FileText : LockKeyhole;
            const relative = path ? path + '/' + entry.name : entry.name;
            return <li key={entry.name}><button className="file-row"
              disabled={entry.kind === 'unavailable'}
              title={entry.kind === 'unavailable' ? t.unavailableEntry : entry.name}
              onClick={() => entry.kind === 'directory' ? setPath(relative) : openFile(relative)}>
              <Icon size={15} className={entry.kind === 'directory' ? 'accent-text' : ''} />
              <span>{entry.name}</span>
              {entry.kind === 'directory' && <ChevronRight className="file-chevron" size={13} />}
            </button></li>;
          })}
        </ul>}
        {state.listing?.truncated && <p className="pane-message">{t.listTruncated}</p>}
      </div>
    </>}
  </section>;
}

interface TerminalEntry {
  prompt: string;
  input: string;
  output: string;
  error?: ErrorCode;
  truncated?: boolean;
}

function Terminal({ project, t }: { project?: Project; t: Text }) {
  const [cwd, setCwd] = useState('');
  const [input, setInput] = useState('');
  const [entries, setEntries] = useState<TerminalEntry[]>([]);
  const [pending, setPending] = useState(false);
  const history = useRef<string[]>([]);
  const historyPosition = useRef(0);
  const previousDraft = useRef('');
  const output = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (output.current) output.current.scrollTop = output.current.scrollHeight;
  }, [entries]);

  function append(entry: TerminalEntry) {
    setEntries(previous => {
      const next = [...previous.slice(-49), entry];
      let total = 0;
      for (let index = next.length - 1; index >= 0; index--) {
        total += next[index].output.length + next[index].input.length + next[index].prompt.length;
        if (total > 200_000) return next.slice(index + 1);
      }
      return next;
    });
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const command = input.trim();
    if (!project || pending || !command) return;
    setInput('');
    setPending(true);
    history.current = [...history.current.slice(-49), command];
    historyPosition.current = history.current.length;
    previousDraft.current = '';
    const entry = { input: command, prompt: '/' + cwd, output: '' };
    try {
      const reply = await backend.runTerminal(project.id, cwd, command);
      setCwd(reply.cwd);
      if (reply.clear) setEntries([]);
      else append({ ...entry, output: reply.output, truncated: reply.truncated });
    } catch (reason) {
      append({ ...entry, error: errorCode(reason) });
    } finally {
      setPending(false);
    }
  }

  return <section className="workspace-pane terminal" aria-label={t.terminal}>
    <div className="pane-heading"><SquareTerminal size={16} /><h2>{t.terminal}</h2>
      <span className="terminal-mode"><LockKeyhole size={12} />{t.readOnly}</span>
      <button className="icon-button" aria-label={t.terminalClear} title={t.terminalClear}
        disabled={!entries.length || pending} onClick={() => { setEntries([]); inputRef.current?.focus(); }}>
        <Trash2 size={14} /></button>
    </div>
    <div className="terminal-output" ref={output} role="log" aria-label={t.terminal}>
      <p className="terminal-start">{project ? t.terminalWelcome : t.terminalNoProject}</p>
      {entries.map((entry, index) => <div key={index} className="terminal-entry">
        <p><span className="terminal-prompt">{entry.prompt} ›</span> {entry.input}</p>
        {(entry.output || entry.error) && <pre className={entry.error ? 'terminal-error' : ''}>
          {entry.error ? t[entry.error] : entry.output}</pre>}
        {entry.truncated && <p className="terminal-start">{t.listTruncated}</p>}
      </div>)}
    </div>
    <form className="terminal-form" onSubmit={submit}>
      <span className="terminal-prompt" aria-hidden="true">/{cwd} ›</span>
      <input ref={inputRef} aria-label={t.terminalInput} value={input} placeholder={t.terminalPlaceholder}
        disabled={!project} readOnly={pending} autoComplete="off" spellCheck={false} maxLength={1024}
        onChange={event => setInput(event.currentTarget.value)}
        onKeyDown={event => {
          if (pending || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
          event.preventDefault();
          const max = history.current.length;
          if (event.key === 'ArrowUp' && historyPosition.current === max) previousDraft.current = input;
          historyPosition.current = Math.max(0, Math.min(max, historyPosition.current + (event.key === 'ArrowUp' ? -1 : 1)));
          setInput(history.current[historyPosition.current] ?? previousDraft.current);
        }} />
      <button className="icon-button" aria-label={t.terminalRun} disabled={!project || pending || !input.trim()}>
        <ArrowUpRight size={17} /></button>
    </form>
  </section>;
}

export function Workspace({ active, t }: { active?: Project; t: Text }) {
  const [left, setLeft] = usePanelSize(224, 152, 300);
  const [right, setRight] = usePanelSize(226, 154, 300);
  const [height, setHeight] = usePanelSize(194, 116, 330);
  const [selected, setSelected] = useState<string>();
  const [preview, setPreview] = useState<FilePreview>();
  const [fileError, setFileError] = useState<ErrorCode>();
  const [fileVersion, setFileVersion] = useState(0);

  useEffect(() => {
    setPreview(undefined);
    setFileError(undefined);
    if (!selected || !active) return;
    let cancelled = false;
    backend.readFile(active.id, selected)
      .then(file => { if (!cancelled) setPreview(file); })
      .catch(error => { if (!cancelled) setFileError(errorCode(error)); });
    return () => { cancelled = true; };
  }, [selected, active, fileVersion]);

  const sizes = {
    '--explorer-width': left + 'px', '--activity-width': right + 'px', '--terminal-height': height + 'px',
  } as CSSProperties;

  return <div className="page-wrap workspace-page">
    <header className="page-heading heading-actions">
      <div><h1>{t.workspace}</h1><p>{t.workspaceDescription}</p></div>
      <a className="button button-secondary" href="#projects"><Folder size={16} />{active?.name ?? t.projects}</a>
    </header>
    <div className="workspace-shell panel" style={sizes}>
      <div className="workspace-columns">
        <Explorer project={active} t={t} openFile={setSelected} />
        <ResizeHandle label={t.resizeExplorer} orientation="vertical" min={152} max={300} size={left} onResize={setLeft} />
        <section className="workspace-pane conversation" aria-label={selected ? t.previewFile : t.conversation}>
          <div className="pane-heading">
            {selected ? <FileText size={16} /> : <MessageSquare size={16} />}
            <h2 title={selected}>{selected ?? t.conversation}</h2>
            {selected ? <button className="icon-button" aria-label={t.close} onClick={() => setSelected(undefined)}>
              <X size={15} /></button> : <Status>{t.unavailable}</Status>}
          </div>
          {selected ? <div className="file-preview pane-scroll">
            {fileError && <ErrorNotice code={fileError} t={t} retry={() => setFileVersion(value => value + 1)} />}
            {!fileError && preview?.path !== selected && <p className="pane-message" role="status">{t.working}</p>}
            {preview?.path === selected && <pre>{preview.content}</pre>}
          </div> : <div className="pane-empty">
            <span className="tile-icon violet"><MessageSquare size={22} /></span>
            <p>{t.conversationUnavailable}</p>
          </div>}
        </section>
        <ResizeHandle label={t.resizeActivity} orientation="vertical" min={154} max={300} size={right} onResize={setRight} reverse />
        <section className="workspace-pane activity" aria-label={t.activity}>
          <div className="pane-heading"><Activity size={16} /><h2>{t.activity}</h2></div>
          <div className="pane-empty"><Status>{t.unavailable}</Status><p>{t.activityUnavailable}</p></div>
        </section>
      </div>
      <ResizeHandle label={t.resizeTerminal} orientation="horizontal" min={116} max={330} size={height} onResize={setHeight} reverse />
      <Terminal project={active} t={t} />
    </div>
  </div>;
}
