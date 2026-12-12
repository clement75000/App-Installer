import { makeStyles, tokens } from '@fluentui/react-components';
import type { AppStatus } from '../../shared/ipc.ts';
import { CommunityPackageCard } from '../components/CommunityPackageCard.tsx';
import { ServerCard } from '../components/ServerCard.tsx';
import { VersionCard } from '../components/VersionCard.tsx';

const useStyles = makeStyles({
  page: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))',
    gap: tokens.spacingHorizontalM,
    alignItems: 'stretch',
  },
});

export function HomePage({ app }: { app: AppStatus }) {
  const styles = useStyles();
  return (
    <div className={styles.page}>
      <VersionCard app={app} />
      {app.kind === 'msfs-community' ? (
        <CommunityPackageCard app={app} />
      ) : (
        <ServerCard app={app} />
      )}
    </div>
  );
}
