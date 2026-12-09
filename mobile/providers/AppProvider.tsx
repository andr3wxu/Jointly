import { AppState } from 'react-native';
import { createContext, ReactNode, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { request } from '@/lib/api';
import type { AppConfig, AppData } from '@/lib/types';

type MutationResponse<T> = { app: AppData; result: T };
type ContextValue = {
  data: AppData | null; config: AppConfig; loading: boolean; busy: boolean; error: string; notice: string;
  refresh: () => Promise<void>; clearError: () => void; clearNotice: () => void;
  mutate: <T>(path: string, body: unknown, method?: string, notice?: string | ((result: T) => string)) => Promise<T | undefined>;
};

const AppContext = createContext<ContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<AppData | null>(null);
  const [config, setConfig] = useState<AppConfig>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const mutating = useRef(false);

  const refresh = useCallback(async () => {
    if (mutating.current) return;
    try {
      const [nextData, nextConfig] = await Promise.all([request<AppData>('/app'), request<AppConfig>('/config')]);
      setData(nextData); setConfig(nextConfig); setError('');
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not load Jointly.');
    } finally { setLoading(false); }
  }, []);

  useEffect(() => {
    refresh();
    const timer = setInterval(() => { if (AppState.currentState === 'active') refresh(); }, 5000);
    const subscription = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearInterval(timer); subscription.remove(); };
  }, [refresh]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);

  const mutate = async <T,>(path: string, body: unknown, method = 'POST', message?: string | ((result: T) => string)): Promise<T | undefined> => {
    if (mutating.current) return;
    mutating.current = true; setBusy(true); setError('');
    try {
      const response = await request<MutationResponse<T>>(path, body, method);
      setData(response.app);
      setNotice(typeof message === 'function' ? message(response.result) : message || 'Saved.');
      return response.result;
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not save this change.');
    } finally { mutating.current = false; setBusy(false); }
  };

  return <AppContext.Provider value={{ data, config, loading, busy, error, notice, refresh, mutate, clearError: () => setError(''), clearNotice: () => setNotice('') }}>{children}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider.');
  return value;
}
