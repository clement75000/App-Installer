import { Badge, Button, makeStyles, Text, tokens } from '@fluentui/react-components';
import type { AppStatus, InstallerStatus } from '../../shared/ipc.ts';

const useStyles = makeStyles({
  sidebar: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalM,
    backgroundColor: tokens.colorNeutralBackground1,
    borderRight: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  title: { padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalS}` },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    margin: 0,
    padding: 0,
  },
  item: { listStyleType: 'none' },
  appButton: { width: '100%', justifyContent: 'space-between' },
  version: { marginTop: 'auto', padding: tokens.spacingHorizontalS },
});

function appBadge(app: AppStatus) {
  if (app.server.state === 'running') return <Badge color="success">Running</Badge>;
  if (!app.installed.current) {
    return (
      <Badge color="informative" appearance="outline">
        Not installed
      </Badge>
    );
  }
  if (app.latest && app.latest.version !== app.installed.current.version) {
    return <Badge color="brand">Update</Badge>;
  }
  return null;
}

export function Sidebar({
  status,
  onSelectApp,
}: {
  status: InstallerStatus;
  onSelectApp: (appId: string) => void;
}) {
  const styles = useStyles();
  return (
    <nav className={styles.sidebar} aria-label="Apps">
      <Text as="h1" size={500} weight="semibold" className={styles.title}>
        {status.productName}
      </Text>
      <ul className={styles.list}>
        {status.apps.map((app) => {
          const current = app.id === status.selectedApp;
          return (
            <li key={app.id} className={styles.item}>
              <Button
                className={styles.appButton}
                appearance={current ? 'primary' : 'subtle'}
                aria-current={current ? 'page' : undefined}
                onClick={() => {
                  onSelectApp(app.id);
                }}
              >
                {app.name}
                {appBadge(app)}
              </Button>
            </li>
          );
        })}
      </ul>
      <Text size={200} className={styles.version}>
        Version {status.installerVersion}
      </Text>
    </nav>
  );
}
