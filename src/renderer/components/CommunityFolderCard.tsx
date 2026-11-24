import {
  Badge,
  Button,
  Card,
  CardHeader,
  makeStyles,
  mergeClasses,
  Spinner,
  Text,
  tokens,
  Tooltip,
} from '@fluentui/react-components';
import { ArrowReset20Regular, Folder20Regular, FolderOpen20Regular } from '@fluentui/react-icons';
import type { CommunityStatus } from '../../shared/ipc.ts';
import { useSurfaceStyles } from '../motion.ts';

const useStyles = makeStyles({
  path: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground2,
    minWidth: 0,
  },
  pathText: {
    flexGrow: 1,
    minWidth: 0,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    overflowWrap: 'anywhere',
  },
  missing: { flexGrow: 1, color: tokens.colorPaletteRedForeground1 },
  icon: { flexShrink: 0, color: tokens.colorNeutralForeground3 },
  others: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  other: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minWidth: 0,
  },
  otherText: { flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' },
  muted: { color: tokens.colorNeutralForeground3 },
  actions: { display: 'flex', gap: tokens.spacingHorizontalS, flexWrap: 'wrap' },
});

/** Which simulator the folder in use belongs to, or that it was chosen by hand. */
function sourceBadge(community: CommunityStatus) {
  const install = community.detected.find((candidate) => candidate.path === community.path);
  if (install) {
    return (
      <Badge appearance="tint" color={community.chosen ? 'brand' : 'informative'}>
        {install.source}
      </Badge>
    );
  }
  if (community.chosen) {
    return (
      <Badge appearance="tint" color="brand">
        Chosen
      </Badge>
    );
  }
  return null;
}

/** The MSFS Community folder every app's add-on checks use, detected or chosen by hand. */
export function CommunityFolderCard({ community }: { community: CommunityStatus | undefined }) {
  const surfaceStyles = useSurfaceStyles();
  const styles = useStyles();
  const others = community?.detected.filter((install) => install.path !== community.path) ?? [];

  return (
    <Card className={surfaceStyles.card}>
      <CardHeader
        header={<Text weight="semibold">MSFS Community folder</Text>}
        description="Where add-ons such as MobiFlight and SimBridge are installed. Detected from MSFS 2024 or MSFS 2020 (Microsoft Store or Steam) unless you choose one."
      />
      {community ? (
        <div className={styles.path}>
          <Folder20Regular className={styles.icon} />
          {community.path ? (
            <Text className={styles.pathText}>{community.path}</Text>
          ) : (
            <Text className={styles.missing}>
              No MSFS 2020 or 2024 install found. Choose the Community folder.
            </Text>
          )}
          {sourceBadge(community)}
        </div>
      ) : (
        <Spinner size="tiny" label="Looking for the simulator…" />
      )}
      {others.length > 0 && (
        <div className={styles.others}>
          <Text size={200} weight="semibold" className={styles.muted}>
            Other simulators found
          </Text>
          {others.map((install) => (
            <div key={install.path} className={styles.other}>
              <span className={styles.otherText}>
                <Text size={200}>{install.source}</Text>
                <Text size={200} className={mergeClasses(styles.pathText, styles.muted)}>
                  {install.path}
                </Text>
              </span>
              <Button
                size="small"
                onClick={() => void window.installer.useDetectedCommunityFolder(install.path)}
              >
                Use this one
              </Button>
            </div>
          ))}
        </div>
      )}
      <div className={styles.actions}>
        <Button
          icon={<Folder20Regular />}
          onClick={() => void window.installer.chooseCommunityFolder()}
        >
          Change…
        </Button>
        {community?.chosen && (
          <Tooltip
            content={community.detected[0]?.path ?? 'No simulator install was found.'}
            relationship="description"
          >
            <Button
              icon={<ArrowReset20Regular />}
              onClick={() => void window.installer.resetCommunityFolder()}
            >
              Use detected folder
            </Button>
          </Tooltip>
        )}
        <Button
          appearance="subtle"
          icon={<FolderOpen20Regular />}
          disabled={!community?.path}
          onClick={() => void window.installer.openCommunityFolder()}
        >
          Open folder
        </Button>
      </div>
    </Card>
  );
}
