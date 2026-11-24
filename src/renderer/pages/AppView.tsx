import {
  Avatar,
  Link,
  makeStyles,
  MessageBar,
  MessageBarBody,
  Tab,
  TabList,
  Text,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { AppStatus } from '../../shared/ipc.ts';
import { enter } from '../motion.ts';
import { AppSettingsPage } from './AppSettingsPage.tsx';
import { HomePage } from './HomePage.tsx';
import { PrerequisitesPage } from './PrerequisitesPage.tsx';

type Page = 'home' | 'prerequisites' | 'settings';
const PAGES: readonly Page[] = ['home', 'prerequisites', 'settings'];
const isPage = (value: unknown): value is Page => PAGES.some((page) => page === value);

const useStyles = makeStyles({
  header: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalL, ...enter },
  heading: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXXS,
    minWidth: 0,
  },
  description: { color: tokens.colorNeutralForeground2 },
  page: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, ...enter },
});

const needsAttention = (app: AppStatus) =>
  app.prerequisites.items?.filter((item) => item.state === 'missing' || item.state === 'warning')
    .length ?? 0;

/** One app: its Home, Prerequisites and Settings pages. */
export function AppView({ app }: { app: AppStatus }) {
  const styles = useStyles();
  const [page, setPage] = useState<Page>('home');
  const attention = needsAttention(app);

  return (
    <>
      <header className={styles.header}>
        <Avatar name={app.name} size={48} shape="square" color="colorful" aria-hidden />
        <div className={styles.heading}>
          <Text as="h2" size={600} weight="semibold">
            {app.name}
          </Text>
          <Text className={styles.description}>{app.description}</Text>
        </div>
      </header>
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
      {app.error && (
        <MessageBar intent="error">
          <MessageBarBody>{app.error}</MessageBarBody>
        </MessageBar>
      )}
      {page === 'home' && attention > 0 && (
        <MessageBar intent="warning">
          <MessageBarBody>
            {attention === 1
              ? '1 prerequisite needs attention.'
              : `${String(attention)} prerequisites need attention.`}{' '}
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
      <div key={page} className={styles.page}>
        {page === 'home' && <HomePage app={app} />}
        {page === 'prerequisites' && <PrerequisitesPage app={app} />}
        {page === 'settings' && <AppSettingsPage app={app} />}
      </div>
    </>
  );
}
