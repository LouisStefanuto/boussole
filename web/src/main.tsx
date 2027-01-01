import { StrictMode, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import { Brand, Loading, Page } from './components/layout';
import { configured } from './lib/supabase';
import { Player } from './player/Player';
import './styles.css';

const Admin = lazy(() => import('./admin/Admin'));

registerSW({ immediate: true });

function App() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const update = () => setHash(location.hash);
    addEventListener('hashchange', update);
    return () => removeEventListener('hashchange', update);
  }, []);
  if (!configured) {
    return (
      <Page>
        <Brand>Configuration manquante</Brand>
        <p>Renseigner VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY, puis reconstruire.</p>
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
