import {
  Button,
  Card,
  CardHeader,
  Link,
  makeStyles,
  MessageBar,
  MessageBarBody,
  Switch,
  Text,
  tokens,
} from '@fluentui/react-components';
import { ArrowSync20Regular } from '@fluentui/react-icons';
import type { InstallerStatus } from '../../shared/ipc.ts';
import { RELEASES_URL } from '../../shared/links.ts';
import { describeSelfUpdate, restartWarning } from '../format.ts';
import { useSurfaceStyles } from '../motion.ts';
import { ChangelogList } from './ChangelogList.tsx';

const useStyles = makeStyles({
  row: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: tokens.spacingHorizontalM,
  },
  label: { whiteSpace: 'nowrap' },
  actions: { display: 'flex', gap: tokens.spacingHorizontalM },
});

/** New versions of the installer itself: automatic or not, and the one waiting. */
export function SelfUpdateCard({ status }: { status: InstallerStatus }) {
  const surfaceStyles = useSurfaceStyles();
  const styles = useStyles();
  const { selfUpdate, autoUpdate } = status;
  const { state, changelog, error } = selfUpdate;
  const offered = state === 'available' || state === 'ready';

  return (
    <Card className={surfaceStyles.card}>
      <CardHeader
        header={<Text weight="semibold">Installer updates</Text>}
        description={
          autoUpdate
            ? 'New versions download in the background and install when you close the installer. It never restarts by itself.'
            : 'New versions are only offered: nothing is downloaded until you accept.'
        }
        action={
          <Switch
            label={<span className={styles.label}>Update automatically</span>}
            labelPosition="before"
            checked={autoUpdate}
            onChange={(_event, data) => void window.installer.setAutoUpdate(data.checked)}
          />
        }
      />
      {error && (
        <MessageBar intent="warning">
          <MessageBarBody>
            {error}{' '}
            <Link onClick={() => void window.installer.openUrl(RELEASES_URL)}>
              Download it from GitHub
            </Link>
          </MessageBarBody>
        </MessageBar>
      )}
      <div className={styles.row}>
        <Text aria-live="polite">
          {describeSelfUpdate(status)} {offered && restartWarning(status.apps)}
        </Text>
        <div className={styles.actions}>
          {offered && (
            <Button appearance="primary" onClick={() => void window.installer.installSelfUpdate()}>
              {state === 'ready' ? 'Restart now' : 'Update and restart'}
            </Button>
          )}
          <Button
            icon={<ArrowSync20Regular />}
            disabled={state === 'checking' || state === 'downloading' || state === 'unsupported'}
            onClick={() => void window.installer.checkSelfUpdate()}
          >
            Check for updates
          </Button>
        </div>
      </div>
      {changelog && <ChangelogList changelog={changelog} />}
    </Card>
  );
}
