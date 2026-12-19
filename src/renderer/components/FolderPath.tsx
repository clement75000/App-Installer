import { makeStyles, Text, tokens } from '@fluentui/react-components';
import { Folder20Regular } from '@fluentui/react-icons';
import { Fragment, type ReactNode } from 'react';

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
});

/** A path that wraps after its separators rather than in the middle of a folder name. */
export function BreakablePath({ path }: { path: string }) {
  return path.split(/(?<=[\\/])/).map((part, index) => (
    <Fragment key={index}>
      {index > 0 && <wbr />}
      {part}
    </Fragment>
  ));
}

/**
 * A folder shown on its own strip: icon, path in monospace, and an optional badge at the end. With
 * no path, `missing` is shown in its place, in red.
 */
export function FolderPath({
  path,
  missing,
  badge,
}: {
  path: string | undefined;
  missing?: string;
  badge?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <div className={styles.path}>
      <Folder20Regular className={styles.icon} />
      {path ? (
        <Text className={styles.pathText}>
          <BreakablePath path={path} />
        </Text>
      ) : (
        <Text className={styles.missing}>{missing}</Text>
      )}
      {badge}
    </div>
  );
}
