import {
  Button,
  Card,
  CardHeader,
  makeStyles,
  Spinner,
  Text,
  tokens,
} from '@fluentui/react-components';
import type { AppStatus } from '../../shared/ipc.ts';
import { PrerequisiteRow } from '../components/PrerequisiteRow.tsx';

const useStyles = makeStyles({
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    margin: 0,
    padding: 0,
  },
});

export function PrerequisitesPage({ app }: { app: AppStatus }) {
  const styles = useStyles();
  const { items, checking, fixing } = app.prerequisites;

  return (
    <Card>
      <CardHeader
        header={<Text weight="semibold">Prerequisites</Text>}
        description={`What ${app.name} needs on this PC.`}
        action={
          <Button
            disabled={checking || fixing !== undefined}
            onClick={() => void window.installer.checkPrerequisites(app.id)}
          >
            Check again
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
