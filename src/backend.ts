import { invoke, isTauri } from '@tauri-apps/api/core';
import type { Language, Text, Theme } from './i18n';

export interface Settings { language: Language; theme: Theme }
export interface Project { id: number; name: string; path: string; openedAt: number }
export interface Bootstrap { settings: Settings; projects: Project[] }
export type EntryKind = 'directory' | 'file' | 'unavailable';
export interface DirectoryEntry { name: string; kind: EntryKind }
export interface DirectoryListing { path: string; entries: DirectoryEntry[]; truncated: boolean }
export interface FilePreview { path: string; content: string }
export interface TerminalReply { cwd: string; output: string; clear: boolean; truncated: boolean }

export const desktop = isTauri();
export const defaults: Settings = { language: 'fr', theme: 'dark' };
const webSettingsKey = 'auraia.preview.preferences';

const errorCodes = [
  'storage', 'incompatibleDatabase', 'internal', 'invalidName', 'invalidPath', 'alreadyExists',
  'notFound', 'permissionDenied', 'io', 'invalidManifest', 'noProject', 'unsupportedEntry',
  'fileTooLarge', 'notText', 'unknownCommand', 'invalidCommand',
] as const satisfies readonly (keyof Text)[];
export type ErrorCode = (typeof errorCodes)[number];

export function errorCode(error: unknown): ErrorCode {
  if (typeof error === 'object' && error && 'code' in error) {
    return errorCodes.find(code => code === error.code) ?? 'internal';
  }
  return 'internal';
}

function previewSettings(): Settings {
  try {
    const raw = localStorage.getItem(webSettingsKey);
    if (!raw) return defaults;
    const candidate: Partial<Settings> = JSON.parse(raw);
    return {
      language: candidate?.language === 'en' ? 'en' : 'fr',
      theme: candidate?.theme === 'light' || candidate?.theme === 'system' ? candidate.theme : 'dark',
    };
  } catch {
    return defaults;
  }
}

export const backend = {
  async bootstrap(): Promise<Bootstrap> {
    return desktop ? invoke('bootstrap') : { settings: previewSettings(), projects: [] };
  },
  async saveSettings(settings: Settings): Promise<Settings> {
    if (desktop) return invoke('save_settings', { settings });
    try {
      localStorage.setItem(webSettingsKey, JSON.stringify(settings));
      return settings;
    } catch {
      throw { code: 'storage' };
    }
  },
  createProject: (name: string) => invoke<Project | null>('create_project', { name }),
  openProject: () => invoke<Project | null>('open_project'),
  openRecent: (projectId: number) => invoke<Project>('open_recent', { projectId }),
  listFiles: (projectId: number, path: string) =>
    invoke<DirectoryListing>('list_files', { projectId, path }),
  readFile: (projectId: number, path: string) =>
    invoke<FilePreview>('read_file', { projectId, path }),
  runTerminal: (projectId: number, cwd: string, input: string) =>
    invoke<TerminalReply>('run_terminal', { projectId, cwd, input }),
};

export function displayPath(path: string) {
  if (path.startsWith('\\\\?\\UNC\\')) return '\\\\' + path.slice(8);
  return path.startsWith('\\\\?\\') ? path.slice(4) : path;
}
