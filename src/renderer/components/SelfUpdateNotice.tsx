import { Button, Link, makeStyles, ProgressBar, Text, tokens } from '@fluentui/react-components';
import { useState } from 'react';
import type { InstallerStatus } from '../../shared/ipc.ts';
import { restartWarning } from '../format.ts';
import { enter } from '../motion.ts';

const useStyles = makeStyles({
  notice: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
    padding: tokens.spacingHorizontalM,
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorBrandBackground2,
    color: tokens.colorNeutralForeground1,
    ...enter,
  },
  actions: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalS },
});

/** A new version of the installer, offered in the sidebar without getting in the way. */
export function SelfUpdateNotice({
  status,
  onShowChanges,
}: {
  status: InstallerStatus;
  onShowChanges: () => void;
}) {
  const styles = useStyles();
  const [dismissed, setDismissed] = useState<string>();
  const { state, version, receivedBytes, totalBytes } = status.selfUpdate;
  const { autoUpdate } = status;
  if (!version || version === dismissed) return null;
  // A download nobody asked for stays quiet until it is ready.
  if (state !== 'ready' && (autoUpdate || !(state === 'available' || state === 'downloading'))) {
    return null;
  }
  const warning = restartWarning(status.apps);

  return (
    <section className={styles.notice} aria-label="Installer update" aria-live="polite">
      <Text weight="semibold">
        {status.productName} {version} is {state === 'ready' ? 'ready' : 'available'}
      </Text>
      {state === 'downloading' ? (
        <ProgressBar
          aria-label="Downloading"
          {...(totalBytes ? { value: receivedBytes / totalBytes } : {})}
        />
      ) : (
        <>
          <Text size={200}>
            {state === 'ready' && autoUpdate && 'It installs when you close the installer. '}
            {warning}{' '}
            <Link inline onClick={onShowChanges}>
              What&apos;s new
            </Link>
          </Text>
          <div className={styles.actions}>
            <Button
              size="small"
              appearance="primary"
              onClick={() => void window.installer.installSelfUpdate()}
            >
              {state === 'ready' ? 'Restart now' : 'Update and restart'}
            </Button>
            <Button
              size="small"
              appearance="subtle"
              onClick={() => {
                setDismissed(version);
              }}
            >
              Later
            </Button>
          </div>
        </>
      )}
    </section>
  );
}
