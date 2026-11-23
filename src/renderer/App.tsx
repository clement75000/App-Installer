import {
  FluentProvider,
  makeStyles,
  MessageBar,
  MessageBarBody,
  Spinner,
  Tab,
  TabList,
  Text,
  tokens,
  webDarkTheme,
  webLightTheme,
} from '@fluentui/react-components';
import { useState } from 'react';
import { HomePage } from './pages/HomePage.tsx';
import { SettingsPage } from './pages/SettingsPage.tsx';
import { useInstallerStatus, usePrefersDark } from './useInstaller.ts';

const useStyles = makeStyles({
  shell: {
    minHeight: '100vh',
    backgroundColor: tokens.colorNeutralBackground2,
    display: 'flex',
    flexDirection: 'column',
  },
  header: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXL,
    padding: `${tokens.spacingVerticalM} ${tokens.spacingHorizontalXL}`,
    backgroundColor: tokens.colorNeutralBackground1,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  main: {
    padding: tokens.spacingHorizontalXL,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    maxWidth: '880px',
    width: '100%',
    boxSizing: 'border-box',
    marginInline: 'auto',
  },
});

type Page = 'home' | 'settings';

export function App() {
  const styles = useStyles();
  const dark = usePrefersDark();
  const status = useInstallerStatus();
  const [page, setPage] = useState<Page>('home');

  return (
    <FluentProvider theme={dark ? webDarkTheme : webLightTheme}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <Text as="h1" size={500} weight="semibold">
            Remote Cockpit
          </Text>
          <TabList
            selectedValue={page}
            onTabSelect={(_event, data) => {
              setPage(data.value === 'settings' ? 'settings' : 'home');
            }}
          >
            <Tab value="home">Home</Tab>
            <Tab value="settings">Settings</Tab>
          </TabList>
        </header>
        <main className={styles.main}>
          {status?.error && (
            <MessageBar intent="error">
              <MessageBarBody>{status.error}</MessageBarBody>
            </MessageBar>
          )}
          {!status && <Spinner label="Loading…" />}
          {status && page === 'home' && <HomePage status={status} />}
          {status && page === 'settings' && <SettingsPage status={status} />}
        </main>
      </div>
    </FluentProvider>
  );
}
