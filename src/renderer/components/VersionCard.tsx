import {
  Button,
  Card,
  CardHeader,
  makeStyles,
  MessageBar,
  MessageBarBody,
  ProgressBar,
  Radio,
  RadioGroup,
  Text,
  tokens,
} from '@fluentui/react-components';
import type { InstallerStatus } from '../../shared/ipc.ts';
import { describeBuild, describeTask, taskProgress } from '../format.ts';

/** A determinate bar when the progress is known, an indeterminate one otherwise. */
const progressValue = (value: number | undefined) => (value === undefined ? {} : { value });

const useStyles = makeStyles({
  rows: { display: 'grid', gridTemplateColumns: 'max-content 1fr', gap: tokens.spacingVerticalS },
  actions: { display: 'flex', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
});

export function VersionCard({ status }: { status: InstallerStatus }) {
  const styles = useStyles();
  const { installed, latest, settings, task } = status;
  const busy = task.kind !== 'idle';
  const upToDate = latest !== undefined && installed.current?.version === latest.version;
  const action = installed.current ? 'Update' : 'Install';
  const taskText = describeTask(task);

  return (
    <Card>
      <CardHeader header={<Text weight="semibold">Version</Text>} />
      <RadioGroup
        layout="horizontal"
        aria-label="Channel"
        value={settings.channel}
        disabled={busy}
        onChange={(_event, data) => {
          void window.installer.updateSettings({
            channel: data.value === 'dev' ? 'dev' : 'stable',
          });
        }}
      >
        <Radio value="stable" label="Stable" />
        <Radio value="dev" label="Development" />
      </RadioGroup>
      {settings.channel === 'dev' && (
        <MessageBar intent="warning">
          <MessageBarBody>Development builds are the newest work and may be broken.</MessageBarBody>
        </MessageBar>
      )}
      {status.installerTooOld && (
        <MessageBar intent="error">
          <MessageBarBody>
            These builds need a newer installer. Update the installer first.
          </MessageBarBody>
        </MessageBar>
      )}

      <div className={styles.rows}>
        <Text>Installed</Text>
        <Text>{installed.current ? describeBuild(installed.current) : 'Not installed'}</Text>
        <Text>Available</Text>
        <Text>{latest ? describeBuild(latest) : 'Unknown, check for updates'}</Text>
      </div>

      {taskText && (
        <div aria-live="polite">
          <Text>{taskText}</Text>
          <ProgressBar {...progressValue(taskProgress(task))} />
        </div>
      )}

      <div className={styles.actions}>
        <Button
          appearance="primary"
          disabled={busy || !latest || upToDate || status.installerTooOld}
          onClick={() => void window.installer.install()}
        >
          {upToDate ? 'Up to date' : action}
        </Button>
        <Button disabled={busy} onClick={() => void window.installer.checkForUpdates()}>
          Check for updates
        </Button>
        {installed.previous && (
          <Button disabled={busy} onClick={() => void window.installer.rollback()}>
            Go back to {installed.previous.version}
          </Button>
        )}
      </div>
    </Card>
  );
}
