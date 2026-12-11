import { CircleAlert, X } from 'lucide-react';
import type { ReactNode } from 'react';
import type { Text } from '../i18n';
import type { ErrorCode } from '../backend';

export function Status({ children, tone }: { children: ReactNode; tone?: 'local' | 'muted' }) {
  return <span className={'status ' + (tone ?? 'muted')}><span aria-hidden="true" />{children}</span>;
}

export function ErrorNotice({ code, t, dismiss, retry }: {
  code: ErrorCode; t: Text; dismiss?: () => void; retry?: () => void;
}) {
  return <div className="notice error-notice" role="alert">
    <CircleAlert size={16} aria-hidden="true" />
    <div><strong>{t.errorTitle}</strong><p>{t[code]}</p></div>
    {retry && <button className="button button-small button-subtle" onClick={retry}>{t.retry}</button>}
    {dismiss && <button className="icon-button" aria-label={t.close} onClick={dismiss}><X size={15} /></button>}
  </div>;
}
