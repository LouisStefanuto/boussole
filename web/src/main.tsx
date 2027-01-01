import { t, useLanguage } from './i18n';
import { StrictMode, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Brand, Loading, Page } from './components/layout';
import { configured } from './lib/supabase';
import { Player } from './player/Player';
import './styles.css';

const Admin = lazy(() => import('./admin/Admin'));
const Landing = lazy(() => import('./landing/Landing'));

// An app installed on the home screen opens straight on the player side.
const installed = matchMedia('(display-mode: standalone)').matches;

registerSW({ immediate: true });

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  useLanguage();
  // The root URL is the home page; the app lives under `#/`.
  if (!hash.startsWith('#/') && !installed) {
    return (
      <Suspense fallback={<Loading />}>
        <Landing />
      </Suspense>
    );
  }
  if (!configured) {
    return (
      <Page>
        <Brand>{t.common.missingConfig}</Brand>
        <p>{t.common.missingConfigHint}</p>
      </Page>
    );
  }
  return hash.startsWith('#/admin') ? (
    <Suspense fallback={<Loading />}>
      <Admin hash={hash} />
    </Suspense>
  ) : (
    <Player hash={hash} />
  );
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
