import {
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Link,
  makeStyles,
  SpinButton,
  Switch,
  Text,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { InstallerStatus } from '../../shared/ipc.ts';
import { TOKEN_HELP_URL } from '../../shared/links.ts';

const useStyles = makeStyles({
  page: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalL },
  row: { display: 'flex', gap: tokens.spacingHorizontalM, alignItems: 'end', flexWrap: 'wrap' },
});

export function SettingsPage({ status }: { status: InstallerStatus }) {
  const styles = useStyles();
  const { settings } = status;
  const [token, setToken] = useState('');
  const serverBusy = status.server.state !== 'stopped' && status.server.state !== 'failed';

  return (
    <div className={styles.page}>
      <Card>
        <CardHeader
          header={<Text weight="semibold">Network</Text>}
          {...(serverBusy ? { description: 'Stop Remote Cockpit to change these.' } : {})}
        />
        <Switch
          label="Reachable from other devices on this network (tablet)"
          checked={settings.lanAccess}
          disabled={serverBusy}
          onChange={(_event, data) =>
            void window.installer.updateSettings({ lanAccess: data.checked })
          }
        />
        <Field label="Port" hint="Default 4380">
          <SpinButton
            value={settings.port}
            min={1024}
            max={65535}
            disabled={serverBusy}
            onChange={(_event, data) => {
              const port = data.value ?? Number(data.displayValue);
              if (Number.isInteger(port) && port >= 1024 && port <= 65535) {
                void window.installer.updateSettings({ port });
              }
            }}
          />
        </Field>
      </Card>

      <Card>
        <CardHeader
          header={<Text weight="semibold">GitHub access</Text>}
          description="While the builds are private, a GitHub token with read access to Remote-Cockpit-Installer is needed. It is stored encrypted for your Windows account."
        />
        <Text>
          {status.hasToken ? 'A token is saved.' : 'No token saved.'}{' '}
          <Link onClick={() => void window.installer.openUrl(TOKEN_HELP_URL)}>
            How to create a token
          </Link>
        </Text>
        <div className={styles.row}>
          <Field label="Token">
            <Input
              type="password"
              value={token}
              onChange={(_event, data) => {
                setToken(data.value);
              }}
            />
          </Field>
          <Button
            appearance="primary"
            disabled={!token.trim()}
            onClick={() => {
              void window.installer.setToken(token).then(() => {
                setToken('');
                return window.installer.checkForUpdates();
              });
            }}
          >
            Save token
          </Button>
          {status.hasToken && (
            <Button onClick={() => void window.installer.setToken(null)}>Remove token</Button>
          )}
        </div>
      </Card>
    </div>
  );
}
