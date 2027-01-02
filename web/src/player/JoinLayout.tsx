// The registration screens, in the art direction of the home page.
import '@fontsource-variable/bricolage-grotesque/opsz.css';
import type { ReactNode } from 'react';
import { Page, TopBar } from '../components/layout';
import { t } from '../i18n';
import photo from '../landing/photos/group.webp';
import './join.css';

export function JoinLayout({ children }: { children: ReactNode }) {
  return (
    <div className="join-page">
      <TopBar />
      <div className="join-hero">
        <img src={photo} alt="" />
        <div className="join-copy">
          <h1>{t.register.title}</h1>
          <p>{t.register.lead}</p>
        </div>
        <Page className="join-form">{children}</Page>
      </div>
    </div>
  );
}
