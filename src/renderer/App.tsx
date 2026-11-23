import {
  FluentProvider,
  makeStyles,
  Spinner,
  tokens,
  webDarkTheme,
  webLightTheme,
} from '@fluentui/react-components';
import { Sidebar } from './components/Sidebar.tsx';
import { AppView } from './pages/AppView.tsx';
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
  const app = status?.apps.find((candidate) => candidate.id === status.selectedApp);

  return (
    <FluentProvider theme={dark ? webDarkTheme : webLightTheme}>
      <div className={styles.shell}>
        {status && (
          <Sidebar
            status={status}
            onSelectApp={(appId) => {
              void window.installer.selectApp(appId);
            }}
          />
        )}
        <main className={styles.main}>
          {!status && <Spinner label="Loading…" />}
          {app && <AppView key={app.id} app={app} />}
        </main>
      </div>
    </FluentProvider>
  );
}
