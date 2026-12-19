import { Badge, Button, Card, makeStyles, Text, tokens } from '@fluentui/react-components';
import { ArrowSync20Regular, FolderOpen20Regular } from '@fluentui/react-icons';
import type { AppStatus } from '../../shared/ipc.ts';
import { surface } from '../motion.ts';
import { CardTitleBar } from './CardTitleBar.tsx';
import { BreakablePath } from './FolderPath.tsx';

const useStyles = makeStyles({
  card: { ...surface },
  path: { fontFamily: tokens.fontFamilyMonospace, overflowWrap: 'anywhere' },
});

type State = { text: string; color: 'success' | 'informative' | 'warning' };

function stateOf(app: AppStatus): State {
  if (!app.installed.current) return { text: 'Not installed', color: 'informative' };
  if (!app.community?.folder) return { text: 'No Community folder', color: 'warning' };
  if (app.community.version === undefined) return { text: 'Not in the folder', color: 'warning' };
  if (app.community.version !== app.installed.current.version) {
    return { text: 'Not the installed build', color: 'warning' };
  }
  return { text: 'In the Community folder', color: 'success' };
}

/** An MSFS add-on: where its package is, instead of a server to start. */
export function CommunityPackageCard({ app }: { app: AppStatus }) {
  const styles = useStyles();
  const { id, installed, task, community } = app;
  const state = stateOf(app);
  const missing = installed.current !== undefined && community?.version === undefined;
  // Another build than the installed one: copying it over is the next step.
  const other =
    installed.current !== undefined &&
    community?.version !== undefined &&
    community.version !== installed.current.version;
  const copyLabel = missing
    ? 'Copy to Community folder'
    : other
      ? `Copy ${installed.current?.version ?? ''}`
      : 'Copy again';

  return (
    <Card className={styles.card}>
      <CardTitleBar
        title="In the simulator"
        badge={<Badge color={state.color}>{state.text}</Badge>}
        actions={
          <>
            <Button
              appearance={missing || other ? 'primary' : 'secondary'}
              icon={<ArrowSync20Regular />}
              disabled={!installed.current || !community?.folder || task.kind !== 'idle'}
              onClick={() => void window.installer.copyToCommunity(id)}
            >
              {copyLabel}
            </Button>
            <Button
              appearance="subtle"
              icon={<FolderOpen20Regular />}
              disabled={!community?.folder}
              onClick={() => void window.installer.openCommunityFolder()}
            >
              Open folder
            </Button>
          </>
        }
      />
      {community?.folder ? (
        <Text>
          {community.version === undefined
            ? `${app.name} is not in `
            : `${app.name} ${community.version} is in `}
          <span className={styles.path}>
            <BreakablePath path={community.folder} />
          </span>
          .{' '}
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
