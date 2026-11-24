import {
  Button,
  Card,
  CardHeader,
  Link,
  makeStyles,
  Text,
  tokens,
} from '@fluentui/react-components';
import { DrinkCoffee20Regular } from '@fluentui/react-icons';
import type { InstallerStatus } from '../../shared/ipc.ts';
import { KOFI_URL, PROJECT_URL } from '../../shared/links.ts';
import { useSurfaceStyles } from '../motion.ts';

const useStyles = makeStyles({
  body: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  actions: { display: 'flex', gap: tokens.spacingHorizontalM, flexWrap: 'wrap' },
});

const open = (url: string) => () => void window.installer.openUrl(url);

/** About the installer: what it is, that it is free, and how to support it. */
export function AboutPage({ status }: { status: InstallerStatus }) {
  const surfaceStyles = useSurfaceStyles();
  const styles = useStyles();
  return (
    <>
      <Card className={surfaceStyles.card}>
        <CardHeader
          header={
            <Text as="h2" weight="semibold">
              {status.productName}
            </Text>
          }
          description={`Version ${status.installerVersion}`}
        />
        <div className={styles.body}>
          <Text>
            Installs, updates and runs flight simulation companion apps, starting with Remote
            Cockpit.
          </Text>
          <Text>
            It is free software under the GNU GPL v3.0, and so are the apps it installs. There is no
            paid version and nothing to unlock.{' '}
            <Link onClick={open(PROJECT_URL)}>Source code on GitHub</Link>
          </Text>
          <Text>
            The licences of the software it includes are in its folder, next to App Installer.exe.
            Not affiliated with FlyByWire Simulations, MobiFlight or Microsoft.
          </Text>
          <Text>For simulation use only.</Text>
        </div>
      </Card>
      <Card className={surfaceStyles.card}>
        <CardHeader
          header={
            <Text as="h2" weight="semibold">
              Support the project
            </Text>
          }
          description="If these apps make your flights better, you can buy me a coffee. It's entirely optional."
        />
        <div className={styles.actions}>
          <Button
            appearance="primary"
            icon={<DrinkCoffee20Regular />}
            aria-label="Support on Ko-fi (opens in your browser)"
            onClick={open(KOFI_URL)}
          >
            Support on Ko-fi
          </Button>
        </div>
      </Card>
    </>
  );
}
