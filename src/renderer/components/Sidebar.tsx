import { Badge, Button, makeStyles, Text, tokens } from '@fluentui/react-components';
import type { AppStatus, InstallerStatus } from '../../shared/ipc.ts';

export type View = 'app' | 'settings';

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
  footer: {
    marginTop: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
  },
});

function appBadge(app: AppStatus) {
  if (app.server.state === 'running') return <Badge color="success">Running</Badge>;
  if (!app.installed.current)
    return (
      <Badge color="informative" appearance="outline">
        Not installed
      </Badge>
    );
  if (app.latest && app.latest.version !== app.installed.current.version) {
    return <Badge color="brand">Update</Badge>;
  }
  return null;
}

export function Sidebar({
  status,
  view,
  onSelectApp,
  onOpenSettings,
}: {
  status: InstallerStatus;
  view: View;
  onSelectApp: (appId: string) => void;
  onOpenSettings: () => void;
}) {
  const styles = useStyles();
  return (
    <nav className={styles.sidebar} aria-label="Apps">
      <Text as="h1" size={500} weight="semibold" className={styles.title}>
        {status.productName}
      </Text>
      <ul className={styles.list}>
        {status.apps.map((app) => {
          const current = view === 'app' && app.id === status.selectedApp;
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
      <div className={styles.footer}>
        <Button
          appearance={view === 'settings' ? 'primary' : 'subtle'}
          aria-current={view === 'settings' ? 'page' : undefined}
          onClick={onOpenSettings}
        >
          Installer settings
        </Button>
        <Text size={200}>Version {status.installerVersion}</Text>
      </div>
    </nav>
  );
}
