import { StrictMode, lazy, Suspense, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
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
      <main className="page">
        <h1>Configuration manquante</h1>
        <p>Renseigner VITE_SUPABASE_URL et VITE_SUPABASE_ANON_KEY, puis reconstruire.</p>
      </main>
    );
  }
  return hash.startsWith('#/admin') ? (
    <Suspense fallback={<main className="page">Chargement…</main>}>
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
