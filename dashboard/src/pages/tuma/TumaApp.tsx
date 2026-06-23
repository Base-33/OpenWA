import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { isAuthenticated } from '../../services/tuma-api';
import { TumaLayout } from '../../components/tuma/TumaLayout';
import './tuma.css';

const TumaLogin = lazy(() => import('./TumaLogin').then(m => ({ default: m.TumaLogin })));
const TumaDashboard = lazy(() => import('./TumaDashboard').then(m => ({ default: m.TumaDashboard })));
const TumaConnect = lazy(() => import('./TumaConnect').then(m => ({ default: m.TumaConnect })));
const TumaApiKeys = lazy(() => import('./TumaApiKeys').then(m => ({ default: m.TumaApiKeys })));
const TumaUsage = lazy(() => import('./TumaUsage').then(m => ({ default: m.TumaUsage })));
const TumaWebhooks = lazy(() => import('./TumaWebhooks').then(m => ({ default: m.TumaWebhooks })));
const TumaBilling = lazy(() => import('./TumaBilling').then(m => ({ default: m.TumaBilling })));
const TumaMessages = lazy(() => import('./TumaMessages').then(m => ({ default: m.TumaMessages })));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
  },
});

function TumaRoutes() {
  const authenticated = isAuthenticated();

  const loadingFallback = (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}>
      <div style={{ color: '#7D2000', fontSize: 14 }}>Loading...</div>
    </div>
  );

  if (!authenticated) {
    return (
      <BrowserRouter basename="/tuma">
        <Suspense fallback={loadingFallback}>
          <Routes>
            <Route path="/login" element={<TumaLogin />} />
            <Route path="*" element={<Navigate to="/login" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    );
  }

  return (
    <BrowserRouter basename="/tuma">
      <Suspense fallback={loadingFallback}>
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/" element={<TumaLayout />}>
            <Route index element={<TumaDashboard />} />
            <Route path="connect" element={<TumaConnect />} />
            <Route path="messages" element={<TumaMessages />} />
            <Route path="webhooks" element={<TumaWebhooks />} />
            <Route path="api-keys" element={<TumaApiKeys />} />
            <Route path="usage" element={<TumaUsage />} />
            <Route path="billing" element={<TumaBilling />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

export default function TumaApp() {
  return (
    <QueryClientProvider client={queryClient}>
      <TumaRoutes />
    </QueryClientProvider>
  );
}
