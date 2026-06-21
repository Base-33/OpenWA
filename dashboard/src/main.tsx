import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './i18n'
import './index.css'
import App from './App.tsx'

const TumaApp = lazy(() => import('./pages/tuma/TumaApp'));

const isTumaMode = window.location.pathname.startsWith('/tuma') || import.meta.env.VITE_TUMA_MODE === 'true';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isTumaMode ? (
      <Suspense fallback={<div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>Loading...</div>}>
        <TumaApp />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
