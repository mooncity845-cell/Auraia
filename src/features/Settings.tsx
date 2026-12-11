import { Check, Globe2, Monitor, Moon, Sun } from 'lucide-react';
import { useState } from 'react';
import { desktop } from '../backend';
import type { Settings } from '../backend';
import type { Text, Theme } from '../i18n';

const themeIcons = { dark: Moon, light: Sun, system: Monitor };

export function SettingsPage({ t, settings, save, pending }: {
  t: Text; settings: Settings; save: (value: Settings) => Promise<boolean>; pending: boolean;
}) {
  const [draft, setDraft] = useState(settings);
  const changed = draft.language !== settings.language || draft.theme !== settings.theme;

  return <div className="page-wrap settings-page">
    <header className="page-heading"><h1>{t.settings}</h1><p>{t.preferencesDescription}</p></header>
    <form className="panel settings-form" onSubmit={event => { event.preventDefault(); void save(draft); }}>
      <fieldset disabled={pending}>
        <legend>{t.appearance}</legend>
        <p>{t.appearanceDescription}</p>
        <div className="theme-choices">
          {(Object.keys(themeIcons) as Theme[]).map(theme => {
            const Icon = themeIcons[theme];
            return <label className="theme-choice" key={theme}>
              <input type="radio" name="theme" checked={draft.theme === theme}
                onChange={() => setDraft(value => ({ ...value, theme }))} />
              <span className={'theme-swatch swatch-' + theme} aria-hidden="true"><i /><i /><i /></span>
              <span className="theme-choice-label"><Icon size={16} />{t[theme]}
                {draft.theme === theme && <Check size={15} className="choice-check" />}</span>
            </label>;
          })}
        </div>
      </fieldset>
      <fieldset disabled={pending} className="language-field">
        <legend>{t.language}</legend>
        <p>{t.languageDescription}</p>
        <div className="language-select"><Globe2 size={16} aria-hidden="true" />
          <select aria-label={t.language} value={draft.language}
            onChange={event => setDraft(value => ({ ...value, language: event.target.value === 'en' ? 'en' : 'fr' }))}>
            <option value="fr">{t.french}</option><option value="en">{t.english}</option>
          </select>
        </div>
      </fieldset>
      <footer className="settings-actions">
        {!desktop && <p>{t.browserSettings}</p>}
        <button className="button button-primary" disabled={!changed || pending}>
          <Check size={16} />{pending ? t.saving : t.save}
        </button>
      </footer>
    </form>
  </div>;
}
