import {
  Button,
  Card,
  CardHeader,
  makeStyles,
  Spinner,
  Text,
  tokens,
} from '@fluentui/react-components';
import { ArrowClockwise20Regular } from '@fluentui/react-icons';
import type { AppStatus } from '../../shared/ipc.ts';
import { PrerequisiteRow } from '../components/PrerequisiteRow.tsx';
import { useSurfaceStyles } from '../motion.ts';

const useStyles = makeStyles({
  action: {
    whiteSpace: 'nowrap',
    flexShrink: 0,
    height: '32px',
    minWidth: '136px',
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    margin: 0,
    padding: 0,
  },
});

export function PrerequisitesPage({ app }: { app: AppStatus }) {
  const surfaceStyles = useSurfaceStyles();
  const styles = useStyles();
  const { items, checking, fixing } = app.prerequisites;

  return (
    <Card className={surfaceStyles.card}>
      <CardHeader
        header={<Text weight="semibold">Prerequisites</Text>}
        description={`What ${app.name} needs on this PC.`}
        action={
          <Button
            className={styles.action}
            disabled={checking || fixing !== undefined}
            icon={checking ? <Spinner size="tiny" /> : <ArrowClockwise20Regular />}
            onClick={() => void window.installer.checkPrerequisites(app.id)}
          >
            {checking ? 'Checking…' : 'Check again'}
          </Button>
        }
      />
      {!items && <Spinner label="Checking…" />}
      {items?.length === 0 && <Text>Nothing to check for this app.</Text>}
      {items && items.length > 0 && (
        <ul className={styles.list} aria-busy={checking}>
          {items.map((item) => (
            <PrerequisiteRow key={item.id} appId={app.id} item={item} fixing={fixing} />
          ))}
        </ul>
      )}
    </Card>
  );
}
