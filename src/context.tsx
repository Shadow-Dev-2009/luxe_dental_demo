import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import type { Profile } from './lib/demoStore';

export type NoticeKind = 'success' | 'error' | 'info';
type AppContextValue = {
  profile: Profile | null;
  setProfile: (profile: Profile | null) => void;
  notify: (message: string, kind?: NoticeKind) => void;
};
const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children, initialProfile }: { children: ReactNode; initialProfile: Profile | null }) {
  const [profile, setProfile] = useState(initialProfile);
  const [notice, setNotice] = useState<{ message: string; kind: NoticeKind } | null>(null);
  const notify = useCallback((message: string, kind: NoticeKind = 'info') => {
    setNotice({ message, kind });
    window.setTimeout(() => setNotice((current) => current?.message === message ? null : current), 4200);
  }, []);
  const value = useMemo(() => ({ profile, setProfile, notify }), [profile, notify]);
  return <AppContext.Provider value={value}>{children}{notice && <div className={`toast toast-${notice.kind}`} role="status"><span>{notice.message}</span><button type="button" aria-label="Dismiss notification" onClick={() => setNotice(null)}>×</button></div>}</AppContext.Provider>;
}

export function useApp() {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider.');
  return value;
}
