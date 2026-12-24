import {
  Button,
  Card,
  makeStyles,
  MessageBar,
  MessageBarBody,
  ProgressBar,
  Radio,
  RadioGroup,
  Text,
  tokens,
} from '@fluentui/react-components';
import {
  ArrowDownload20Regular,
  ArrowSync20Regular,
  ArrowUndo20Regular,
} from '@fluentui/react-icons';
import type { AppStatus } from '../../shared/ipc.ts';
import { describeBuild, describeTask, taskProgress } from '../format.ts';
import { surface } from '../motion.ts';
import { CardTitleBar } from './CardTitleBar.tsx';
import { ChangelogList } from './ChangelogList.tsx';
import { UninstallButton } from './UninstallButton.tsx';

/** A determinate bar when the progress is known, an indeterminate one otherwise. */
const progressValue = (value: number | undefined) => (value === undefined ? {} : { value });

const useStyles = makeStyles({
  card: { ...surface },
  rows: {
    display: 'grid',
    gridTemplateColumns: 'max-content 1fr',
    columnGap: tokens.spacingHorizontalXL,
    rowGap: tokens.spacingVerticalXS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  key: { color: tokens.colorNeutralForeground3 },
  task: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  actions: { display: 'flex', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
});

export function VersionCard({ app }: { app: AppStatus }) {
  const styles = useStyles();
  const { id, installed, latest, settings, task } = app;
  const busy = task.kind !== 'idle';
  const upToDate = latest !== undefined && installed.current?.version === latest.version;
  const taskText = describeTask(task);

  return (
    <Card className={styles.card}>
      <CardTitleBar
        title="Version"
        actions={
          <RadioGroup
            layout="horizontal"
            aria-label="Channel"
            value={settings.channel}
            disabled={busy}
            onChange={(_event, data) => {
              void window.installer.updateAppSettings(id, {
                channel: data.value === 'dev' ? 'dev' : 'stable',
              });
            }}
          >
            <Radio value="stable" label="Stable" />
            <Radio value="dev" label="Development" />
          </RadioGroup>
        }
      />

      {settings.channel === 'dev' && (
        <MessageBar intent="warning">
          <MessageBarBody>Development builds are the newest work and may be broken.</MessageBarBody>
        </MessageBar>
      )}
      {app.installerTooOld && (
        <MessageBar intent="error">
          <MessageBarBody>
            These builds need a newer installer. Update the installer first.
          </MessageBarBody>
        </MessageBar>
      )}

      <div className={styles.rows}>
        <Text className={styles.key}>Installed</Text>
        <Text>{installed.current ? describeBuild(installed.current) : 'Not installed'}</Text>
        <Text className={styles.key}>Available</Text>
        <Text>{latest ? describeBuild(latest) : 'Unknown, check for updates'}</Text>
      </div>

      {app.changelog && <ChangelogList changelog={app.changelog} />}

      {taskText && (
        <div aria-live="polite" className={styles.task}>
          <Text>{taskText}</Text>
          <ProgressBar {...progressValue(taskProgress(task))} />
        </div>
      )}

      <div className={styles.actions}>
        <Button
          appearance="primary"
          icon={<ArrowDownload20Regular />}
          disabled={busy || !latest || upToDate || app.installerTooOld}
          onClick={() => void window.installer.install(id)}
        >
          {upToDate ? 'Up to date' : installed.current ? 'Update' : 'Install'}
        </Button>
        <Button
          icon={<ArrowSync20Regular />}
          disabled={busy}
          onClick={() => void window.installer.checkForUpdates(id)}
        >
          Check for updates
        </Button>
        {installed.previous && (
          <Button
            icon={<ArrowUndo20Regular />}
            disabled={busy}
            onClick={() => void window.installer.rollback(id)}
          >
            Go back to {installed.previous.version}
          </Button>
        )}
        {installed.current && <UninstallButton app={app} disabled={busy} />}
      </div>
    </Card>
  );
}
