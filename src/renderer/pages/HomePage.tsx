import { makeStyles, tokens } from '@fluentui/react-components';
import type { AppStatus } from '../../shared/ipc.ts';
import { ServerCard } from '../components/ServerCard.tsx';
import { VersionCard } from '../components/VersionCard.tsx';

const useStyles = makeStyles({
  page: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
});

export function HomePage({ app }: { app: AppStatus }) {
  const styles = useStyles();
  return (
    <div className={styles.page}>
      <VersionCard app={app} />
      <ServerCard app={app} />
    </div>
  );
}
