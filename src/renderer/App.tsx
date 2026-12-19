import {
  FluentProvider,
  makeStyles,
  MessageBar,
  MessageBarBody,
  Spinner,
  tokens,
} from '@fluentui/react-components';
import { useMemo, useState } from 'react';
import { Sidebar, type View } from './components/Sidebar.tsx';
import { AboutPage } from './pages/AboutPage.tsx';
import { AppView } from './pages/AppView.tsx';
import { InstallerSettingsPage } from './pages/InstallerSettingsPage.tsx';
import { buildTheme, useAppearance } from './theme.ts';
import { useInstallerStatus, usePrefersDark } from './useInstaller.ts';

const useStyles = makeStyles({
  shell: {
    height: '100vh',
    display: 'grid',
    // Narrower on a small window, so the page's cards keep their width.
    gridTemplateColumns: 'clamp(200px, 22vw, 260px) minmax(0, 1fr)',
    backgroundColor: tokens.colorNeutralBackground2,
  },
  scroller: { overflowY: 'auto', scrollbarGutter: 'stable' },
  main: {
    padding: `${tokens.spacingVerticalXL} clamp(16px, 3vw, 32px)`,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    maxWidth: '1040px',
    marginInline: 'auto',
    boxSizing: 'border-box',
  },
});

export function App() {
  const styles = useStyles();
  const systemDark = usePrefersDark();
  const { mode, accent } = useAppearance();
  const dark = mode === 'system' ? systemDark : mode === 'dark';
  const theme = useMemo(() => buildTheme(accent, dark), [accent, dark]);
  const status = useInstallerStatus();
  const [view, setView] = useState<View>('app');
  const app = status?.apps.find((candidate) => candidate.id === status.selectedApp);

  return (
    <FluentProvider theme={theme}>
      <div className={styles.shell}>
        {status && (
          <Sidebar
            status={status}
            view={view}
            onSelectApp={(appId) => {
              setView('app');
              void window.installer.selectApp(appId);
            }}
            onOpenSettings={() => {
              setView('settings');
            }}
            onOpenAbout={() => {
              setView('about');
            }}
          />
        )}
        <div className={styles.scroller}>
          <main className={styles.main}>
            {!status && <Spinner label="Loading…" />}
            {status?.error && (
              <MessageBar intent="error">
                <MessageBarBody>{status.error}</MessageBarBody>
              </MessageBar>
            )}
            {status && view === 'settings' && <InstallerSettingsPage status={status} />}
            {status && view === 'about' && <AboutPage status={status} />}
            {app && view === 'app' && <AppView key={app.id} app={app} />}
          </main>
        </div>
      </div>
    </FluentProvider>
  );
}
