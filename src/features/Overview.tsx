import { ArrowRight, ArrowUpRight, Box, Sparkles } from 'lucide-react';
import type { Project } from '../backend';
import type { Language, Text } from '../i18n';
import { futureModules, navigation } from '../navigation';
import { Status } from '../components/ui';
import { ProjectActions, ProjectList } from './Projects';
import type { ProjectActionsProps } from './Projects';
import heroImage from '../assets/forge-landscape.webp';

type FuturePage = keyof typeof futureModules;
const featuredModules = ['build', 'animation', 'ui', 'vfx'] as const;

export function Overview({ t, language, projects, active, available, onCreate, onOpen, openRecent }: ProjectActionsProps & {
  language: Language; projects: Project[]; active?: Project; openRecent: (id: number) => void;
}) {
  return <div className="page-wrap overview">
    <section className="hero" aria-labelledby="hero-heading">
      <img className="hero-image" src={heroImage} alt="" fetchPriority="high" />
      <div className="hero-scrim" />
      <div className="hero-content">
        <span className="hero-label"><span />{t.foundation}</span>
        <h1 id="hero-heading">{t.heroFirst}<br /><span>{t.heroSecond}</span></h1>
        <p>{t.heroDescription}</p>
        <ProjectActions t={t} available={available} onCreate={onCreate} onOpen={onOpen} />
      </div>
    </section>

    <div className="overview-grid">
      <section className="panel recent-panel" aria-labelledby="recent-heading">
        <div className="section-heading">
          <h2 id="recent-heading">{t.recent}</h2>
          <a className="text-link" href="#projects">{t.listAll}<ArrowRight size={14} /></a>
        </div>
        <ProjectList {...{ t, language, active, openRecent }} projects={projects.slice(0, 2)}
          disabled={!available} compact />
      </section>
      <section className="panel workspace-promo" aria-labelledby="workspace-promo">
        <span className="promo-texture" aria-hidden="true"><Box strokeWidth={0.55} /></span>
        <span className="tile-icon violet"><Sparkles size={20} /></span>
        <h2 id="workspace-promo">{t.workspace}</h2>
        <p>{t.workspaceDescription}</p>
        <a className="text-link" href="#workspace">{t.openWorkspace}<ArrowUpRight size={15} /></a>
      </section>
    </div>

    <section aria-labelledby="studio-heading" className="studio-section">
      <div className="section-heading studio-heading"><h2 id="studio-heading">{t.studiosHeading}</h2></div>
      <div className="studio-grid">
        {featuredModules.map(page => {
          const Icon = navigation[page].icon;
          return <a className="module-card panel" key={page} href={'#' + page}>
            <div className="module-card-top">
              <span className={'tile-icon ' + futureModules[page].color}><Icon size={18} /></span>
              <ArrowUpRight size={16} className="row-arrow" aria-hidden="true" />
            </div>
            <h3>{t[page]}</h3>
            <Status>{t.unavailable}</Status>
          </a>;
        })}
      </div>
    </section>
  </div>;
}

export function FutureModule({ page, t }: { page: FuturePage; t: Text }) {
  const { description, color } = futureModules[page];
  const Icon = navigation[page].icon;
  return <div className="page-wrap">
    <header className="page-heading"><h1>{t[page]}</h1><p>{t[description]}</p></header>
    <section className="panel future-panel">
      <span className={'tile-icon ' + color}><Icon size={25} /></span>
      <h2>{t.unavailable}</h2>
      <p>{t.moduleFuture}</p>
    </section>
  </div>;
}
