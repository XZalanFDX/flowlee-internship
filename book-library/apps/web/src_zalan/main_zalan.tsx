import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { appConfig } from './config_zalan';
import './index_zalan.css';
import App from './App_zalan';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
    },
  },
});

async function enableMocking(): Promise<void> {
  if (!appConfig.useMock) {
    return;
  }

  const { worker } = await import('./mocks_zalan/browser_zalan');
  await worker.start({
    onUnhandledFrame: 'bypass',
  });
}

enableMocking().then(() => {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </StrictMode>
  );
});
