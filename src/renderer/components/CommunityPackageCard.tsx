import {
  Badge,
  Button,
  Card,
  CardHeader,
  makeStyles,
  Text,
  tokens,
} from '@fluentui/react-components';
import { ArrowSync20Regular, FolderOpen20Regular } from '@fluentui/react-icons';
import type { AppStatus } from '../../shared/ipc.ts';
import { surface } from '../motion.ts';

const useStyles = makeStyles({
  card: { ...surface },
  title: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  actions: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM },
  path: { fontFamily: tokens.fontFamilyMonospace, wordBreak: 'break-all' },
});

type State = { text: string; color: 'success' | 'informative' | 'warning' };

function stateOf(app: AppStatus): State {
  if (!app.installed.current) return { text: 'Not installed', color: 'informative' };
  if (!app.community?.folder) return { text: 'No Community folder', color: 'warning' };
  if (app.community.version === undefined) return { text: 'Not in the folder', color: 'warning' };
  return { text: 'In the Community folder', color: 'success' };
}

/** An MSFS add-on: where its package is, instead of a server to start. */
export function CommunityPackageCard({ app }: { app: AppStatus }) {
  const styles = useStyles();
  const { id, installed, task, community } = app;
  const state = stateOf(app);
  const missing = installed.current !== undefined && community?.version === undefined;

  return (
    <Card className={styles.card}>
      <CardHeader
        header={
          <span className={styles.title}>
            <Text size={400} weight="semibold">
              In the simulator
            </Text>
            <Badge color={state.color}>{state.text}</Badge>
          </span>
        }
        action={
          <div className={styles.actions}>
            <Button
              appearance={missing ? 'primary' : 'secondary'}
              icon={<ArrowSync20Regular />}
              disabled={!installed.current || !community?.folder || task.kind !== 'idle'}
              onClick={() => void window.installer.copyToCommunity(id)}
            >
              {missing ? 'Copy to Community folder' : 'Copy again'}
            </Button>
            <Button
              appearance="subtle"
              icon={<FolderOpen20Regular />}
              disabled={!community?.folder}
              onClick={() => void window.installer.openCommunityFolder()}
            >
              Open folder
            </Button>
          </div>
        }
      />
      {community?.folder ? (
        <Text>
          {community.version === undefined
            ? `${app.name} is not in `
            : `${app.name} ${community.version} is in `}
          <span className={styles.path}>{community.folder}</span>.{' '}
          {community.version !== undefined &&
            'Start the simulator and open it from the in-game toolbar.'}
        </Text>
      ) : (
        <Text>
          No MSFS Community folder was found. Choose it on the Prerequisites page, then copy{' '}
          {app.name} there.
        </Text>
      )}
    </Card>
  );
}
