import {
  FluentProvider,
  makeStyles,
  MessageBar,
  MessageBarBody,
  Spinner,
  tokens,
  webDarkTheme,
  webLightTheme,
} from '@fluentui/react-components';
import { useState } from 'react';
import { Sidebar, type View } from './components/Sidebar.tsx';
import { AppView } from './pages/AppView.tsx';
import { InstallerSettingsPage } from './pages/InstallerSettingsPage.tsx';
import { useInstallerStatus, usePrefersDark } from './useInstaller.ts';

const useStyles = makeStyles({
  shell: {
    minHeight: '100vh',
    display: 'grid',
    gridTemplateColumns: 'minmax(200px, 240px) 1fr',
    backgroundColor: tokens.colorNeutralBackground2,
  },
  main: {
    padding: tokens.spacingHorizontalXL,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    maxWidth: '880px',
    width: '100%',
    boxSizing: 'border-box',
  },
});

export function App() {
  const styles = useStyles();
  const dark = usePrefersDark();
  const status = useInstallerStatus();
  const [view, setView] = useState<View>('app');
  const app = status?.apps.find((candidate) => candidate.id === status.selectedApp);

  return (
    <FluentProvider theme={dark ? webDarkTheme : webLightTheme}>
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
          />
        )}
        <main className={styles.main}>
          {!status && <Spinner label="Loading…" />}
          {status?.error && (
            <MessageBar intent="error">
              <MessageBarBody>{status.error}</MessageBarBody>
            </MessageBar>
          )}
          {status && view === 'settings' && <InstallerSettingsPage status={status} />}
          {app && view === 'app' && <AppView key={app.id} app={app} />}
        </main>
      </div>
    </FluentProvider>
  );
}
