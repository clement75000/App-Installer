import {
  FluentProvider,
  Link,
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
import type { InstallerStatus } from '../shared/ipc.ts';
import { HomePage } from './pages/HomePage.tsx';
import { PrerequisitesPage } from './pages/PrerequisitesPage.tsx';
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

type Page = 'home' | 'prerequisites' | 'settings';
const PAGES: readonly Page[] = ['home', 'prerequisites', 'settings'];
const isPage = (value: unknown): value is Page => PAGES.some((page) => page === value);

const needsAttention = (status: InstallerStatus) =>
  status.prerequisites.items?.filter((item) => item.state === 'missing' || item.state === 'warning')
    .length ?? 0;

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
              if (isPage(data.value)) setPage(data.value);
            }}
          >
            <Tab value="home">Home</Tab>
            <Tab value="prerequisites">Prerequisites</Tab>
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
          {status && page === 'home' && needsAttention(status) > 0 && (
            <MessageBar intent="warning">
              <MessageBarBody>
                {needsAttention(status) === 1
                  ? '1 prerequisite needs attention.'
                  : `${String(needsAttention(status))} prerequisites need attention.`}{' '}
                <Link
                  onClick={() => {
                    setPage('prerequisites');
                  }}
                >
                  Open Prerequisites
                </Link>
              </MessageBarBody>
            </MessageBar>
          )}
          {status && page === 'home' && <HomePage status={status} />}
          {status && page === 'prerequisites' && <PrerequisitesPage status={status} />}
          {status && page === 'settings' && <SettingsPage status={status} />}
        </main>
      </div>
    </FluentProvider>
  );
}
