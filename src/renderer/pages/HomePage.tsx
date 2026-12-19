import { makeStyles, tokens } from '@fluentui/react-components';
import type { AppStatus } from '../../shared/ipc.ts';
import { CommunityPackageCard } from '../components/CommunityPackageCard.tsx';
import { ServerCard } from '../components/ServerCard.tsx';
import { VersionCard } from '../components/VersionCard.tsx';
import { WorkFolderCard } from '../components/WorkFolderCard.tsx';

const useStyles = makeStyles({
  page: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 380px), 1fr))',
    gap: tokens.spacingHorizontalM,
    alignItems: 'stretch',
  },
  // Its folder path is long: it takes the whole row rather than a narrow column.
  wide: { gridColumn: '1 / -1' },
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
      {/* Also for a package copied in by hand: its folder is there once it has run. */}
      {app.workFolder && (app.installed.current || app.workFolder.path) && (
        <div className={styles.wide}>
          <WorkFolderCard app={app} folder={app.workFolder} />
        </div>
      )}
    </div>
  );
}
