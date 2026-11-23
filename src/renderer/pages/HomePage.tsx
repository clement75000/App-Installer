import { makeStyles, tokens } from '@fluentui/react-components';
import type { InstallerStatus } from '../../shared/ipc.ts';
import { ServerCard } from '../components/ServerCard.tsx';
import { VersionCard } from '../components/VersionCard.tsx';

const useStyles = makeStyles({
  page: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
});

export function HomePage({ status }: { status: InstallerStatus }) {
  const styles = useStyles();
  return (
    <div className={styles.page}>
      <VersionCard status={status} />
      <ServerCard status={status} />
    </div>
  );
}
