import {
  Button,
  Card,
  CardHeader,
  makeStyles,
  Spinner,
  Text,
  tokens,
} from '@fluentui/react-components';
import type { InstallerStatus } from '../../shared/ipc.ts';
import { PrerequisiteRow } from '../components/PrerequisiteRow.tsx';

const useStyles = makeStyles({
  list: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
});

export function PrerequisitesPage({ status }: { status: InstallerStatus }) {
  const styles = useStyles();
  const { items, checking, fixing } = status.prerequisites;

  return (
    <Card>
      <CardHeader
        header={<Text weight="semibold">Prerequisites</Text>}
        description="What Remote Cockpit needs on this PC and in Microsoft Flight Simulator."
        action={
          <Button
            disabled={checking || fixing !== undefined}
            onClick={() => void window.installer.checkPrerequisites()}
          >
            Check again
          </Button>
        }
      />
      {!items && <Spinner label="Checking…" />}
      {items && (
        <ul className={styles.list} aria-busy={checking}>
          {items.map((item) => (
            <PrerequisiteRow key={item.id} item={item} fixing={fixing} />
          ))}
        </ul>
      )}
    </Card>
  );
}
