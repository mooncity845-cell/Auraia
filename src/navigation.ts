import {
  Activity, Box, Cable, FolderClosed, Gamepad2, House, LayoutTemplate,
  PlugZap, Settings, Sparkles, WandSparkles, Workflow,
} from 'lucide-react';
import type { Text } from './i18n';

export const navigation = {
  home: { icon: House },
  projects: { icon: FolderClosed },
  workspace: { icon: Sparkles },
  build: { icon: Box },
  animation: { icon: Workflow },
  ui: { icon: LayoutTemplate },
  vfx: { icon: WandSparkles },
  design: { icon: Gamepad2 },
  skills: { icon: PlugZap },
  mcp: { icon: Cable },
  tests: { icon: Activity },
  settings: { icon: Settings },
};

export type Page = keyof typeof navigation;

export const navGroups = [
  { title: 'workGroup', pages: ['home', 'projects', 'workspace'] },
  { title: 'studioGroup', pages: ['build', 'animation', 'ui', 'vfx', 'design'] },
  { title: 'toolsGroup', pages: ['skills', 'mcp', 'tests'] },
] as const;

export const futureModules = {
  build: { description: 'buildDescription', color: 'violet' },
  animation: { description: 'animationDescription', color: 'cyan' },
  ui: { description: 'uiDescription', color: 'rose' },
  vfx: { description: 'vfxDescription', color: 'violet' },
  design: { description: 'designDescription', color: 'cyan' },
  skills: { description: 'skillsDescription', color: 'violet' },
  mcp: { description: 'mcpDescription', color: 'cyan' },
  tests: { description: 'testsDescription', color: 'rose' },
} as const satisfies Partial<Record<Page, { description: keyof Text; color: string }>>;

export function currentPage(): Page {
  const name = location.hash.slice(1).toLowerCase();
  return Object.hasOwn(navigation, name) ? name as Page : 'home';
}
