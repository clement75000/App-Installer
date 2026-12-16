import {
  Badge,
  Button,
  Card,
  CardHeader,
  makeStyles,
  Text,
  tokens,
  Tooltip,
} from '@fluentui/react-components';
import { ArrowReset20Regular, Folder20Regular, FolderOpen20Regular } from '@fluentui/react-icons';
import type { AppStatus } from '../../shared/ipc.ts';
import { useSurfaceStyles } from '../motion.ts';

const useStyles = makeStyles({
  path: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground2,
    minWidth: 0,
  },
  pathText: {
    flexGrow: 1,
    minWidth: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: 'anywhere',
  },
  icon: { flexShrink: 0, color: tokens.colorNeutralForeground3 },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
});

/**
 * Where the app's builds and data live. A server can be moved, and go back to the default. An MSFS
 * add-on's builds are small and the simulator never reads them: the folder is only shown.
 */
export function InstallFolderCard({ app }: { app: AppStatus }) {
  const surfaceStyles = useSurfaceStyles();
  const styles = useStyles();
  const { id, folder, task } = app;
  const busy = task.kind !== 'idle';
  const addon = app.kind === 'msfs-community';

  return (
    <Card className={surfaceStyles.card}>
      <CardHeader
        header={<Text weight="semibold">{addon ? 'Downloaded versions' : 'Install location'}</Text>}
        description={
          addon
            ? `The installer keeps the current and the previous version of ${app.name} here, to go back to the previous one or copy it into the Community folder again without downloading. The simulator never reads this folder.`
            : 'Builds and data are moved to the new folder. A running app is stopped while it moves, then started again.'
        }
      />
      <div className={styles.path}>
        <Folder20Regular className={styles.icon} />
        <Text className={styles.pathText}>{folder.path}</Text>
        {!addon && (
          <Badge appearance="tint" color={folder.isDefault ? 'informative' : 'brand'}>
            {folder.isDefault ? 'Default' : 'Custom'}
          </Badge>
        )}
      </div>
      <div className={styles.actions}>
        {!addon && (
          <Button
            icon={<Folder20Regular />}
            disabled={busy}
            onClick={() => void window.installer.chooseInstallFolder(id)}
          >
            Change…
          </Button>
        )}
        {/* An add-on moved by an older installer can still go back to the default. */}
        {!folder.isDefault && (
          <Tooltip content={folder.defaultPath} relationship="description">
            <Button
              icon={<ArrowReset20Regular />}
              disabled={busy}
              onClick={() => void window.installer.resetInstallFolder(id)}
            >
              Reset to default
            </Button>
          </Tooltip>
        )}
        <Button
          appearance="subtle"
          icon={<FolderOpen20Regular />}
          onClick={() => void window.installer.openInstallFolder(id)}
        >
          Open folder
        </Button>
      </div>
    </Card>
  );
}
