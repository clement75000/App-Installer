import { useEffect, useState } from 'react';
import type { InstallerStatus } from '../shared/ipc.ts';

/** The status pushed by the main process. */
export function useInstallerStatus(): InstallerStatus | undefined {
  const [status, setStatus] = useState<InstallerStatus>();
  useEffect(() => {
    const unsubscribe = window.installer.onStatus(setStatus);
    void window.installer.getStatus().then(setStatus);
    return unsubscribe;
  }, []);
  return status;
}

/** Whether the OS asks for a dark theme, kept up to date. */
export function usePrefersDark(): boolean {
  const query = '(prefers-color-scheme: dark)';
  const [dark, setDark] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const onChange = (event: MediaQueryListEvent) => {
      setDark(event.matches);
    };
    media.addEventListener('change', onChange);
    return () => {
      media.removeEventListener('change', onChange);
    };
  }, []);
  return dark;
}
