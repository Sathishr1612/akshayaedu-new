import { BrowserRouter, HashRouter } from 'react-router-dom';
import { isPreview } from '@/lib/env';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AuthProvider } from '@/features/auth/AuthProvider';
import AppRoutes from '@/routes';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false } } });

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      {isPreview ? <HashRouter><AuthProvider><AppRoutes /></AuthProvider></HashRouter> : <BrowserRouter basename="/portal">
        <AuthProvider><AppRoutes /></AuthProvider>
      </BrowserRouter>}
    </QueryClientProvider>
  );
}
