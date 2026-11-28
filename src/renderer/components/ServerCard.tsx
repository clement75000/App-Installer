import {
  Badge,
  Button,
  Card,
  CardHeader,
  Link,
  makeStyles,
  Text,
  tokens,
} from '@fluentui/react-components';
import { DocumentText20Regular, Play20Filled, Stop20Filled } from '@fluentui/react-icons';
import type { AppStatus, ServerState } from '../../shared/ipc.ts';
import { surface } from '../motion.ts';
import { QrCode } from './QrCode.tsx';

const useStyles = makeStyles({
  card: { ...surface },
  body: {
    display: 'flex',
    gap: tokens.spacingHorizontalXXL,
    flexWrap: 'wrap',
    alignItems: 'center',
  },
  details: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  code: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase600,
    letterSpacing: '0.12em',
  },
  title: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  actions: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM },
});

const LABELS: Record<ServerState, { text: string; color: 'success' | 'informative' | 'danger' }> = {
  stopped: { text: 'Stopped', color: 'informative' },
  starting: { text: 'Starting…', color: 'informative' },
  running: { text: 'Running', color: 'success' },
  stopping: { text: 'Stopping…', color: 'informative' },
  failed: { text: 'Stopped with an error', color: 'danger' },
};

export function ServerCard({ app }: { app: AppStatus }) {
  const styles = useStyles();
  const { id, server, installed, task } = app;
  const label = LABELS[server.state];
  const active = server.state === 'running' || server.state === 'starting';
  const url = server.urls[0];

  return (
    <Card className={styles.card}>
      <CardHeader
        header={
          <span className={styles.title}>
            <Text size={400} weight="semibold">
              Run
            </Text>
            <Badge color={label.color}>{label.text}</Badge>
          </span>
        }
        action={
          <div className={styles.actions}>
            {active ? (
              <Button icon={<Stop20Filled />} onClick={() => void window.installer.stop(id)}>
                Stop
              </Button>
            ) : (
              <Button
                appearance="primary"
                icon={<Play20Filled />}
                disabled={!installed.current || task.kind !== 'idle' || server.state === 'stopping'}
                onClick={() => void window.installer.start(id)}
              >
                Start
              </Button>
            )}
            <Button
              appearance="subtle"
              icon={<DocumentText20Regular />}
              onClick={() => void window.installer.openLogs(id)}
            >
              Open logs
            </Button>
          </div>
        }
      />
      {server.error && <Text role="alert">{server.error}</Text>}

      {server.state === 'running' && url && (
        <div className={styles.body}>
          <QrCode value={url} label={`QR code for ${url}`} />
          <div className={styles.details}>
            <Text>On the tablet or phone, open:</Text>
            {server.urls.map((address) => (
              <Link key={address} onClick={() => void window.installer.openUrl(address)}>
                {address}
              </Link>
            ))}
            {app.pairs && server.pairingCode && (
              <>
                <Text>Pairing code</Text>
                <Text className={styles.code} aria-label={`Pairing code ${server.pairingCode}`}>
                  {server.pairingCode}
                </Text>
              </>
            )}
          </div>
        </div>
      )}
    </Card>
  );
}
