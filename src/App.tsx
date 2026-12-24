import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Storefront } from './components/Storefront';
import { AdminPanel } from './components/AdminPanel';
import { testFirestoreConnection } from './lib/firebase';

function resolveRoute(): 'store' | 'admin' {
  if (typeof window === 'undefined') return 'store';
  const params = new URLSearchParams(window.location.search);
  if (params.get('page') === 'admin') return 'admin';
  if (window.location.pathname.startsWith('/admin')) return 'admin';
  return 'store';
}

export default function App() {
  const [route, setRoute] = useState<'store' | 'admin'>(resolveRoute);

  useEffect(() => {
    void testFirestoreConnection();
    const onPopState = () => setRoute(resolveRoute());
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = (next: 'store' | 'admin') => {
    const targetPath = next === 'admin' ? '/admin' : '/';
    if (window.location.pathname !== targetPath || window.location.search) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <ErrorBoundary>
      {route === 'admin' ? (
        <AdminPanel onBackStore={() => navigate('store')} />
      ) : (
        <Storefront onNavigateAdmin={() => navigate('admin')} />
      )}
    </ErrorBoundary>
  );
}
