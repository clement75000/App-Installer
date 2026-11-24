import { Card, CardHeader, Field, SpinButton, Switch, Text } from '@fluentui/react-components';
import type { AppStatus } from '../../shared/ipc.ts';
import { InstallFolderCard } from '../components/InstallFolderCard.tsx';
import { useSurfaceStyles } from '../motion.ts';

/** One app's install location and network settings. */
export function AppSettingsPage({ app }: { app: AppStatus }) {
  const surfaceStyles = useSurfaceStyles();
  const { id, settings } = app;
  const serverBusy = app.server.state !== 'stopped' && app.server.state !== 'failed';

  return (
    <>
      <InstallFolderCard app={app} />
      <Card className={surfaceStyles.card}>
        <CardHeader
          header={<Text weight="semibold">Network</Text>}
          {...(serverBusy ? { description: `Stop ${app.name} to change these.` } : {})}
        />
        <Switch
          label="Reachable from other devices on this network (tablet, phone)"
          checked={settings.lanAccess}
          disabled={serverBusy}
          onChange={(_event, data) =>
            void window.installer.updateAppSettings(id, { lanAccess: data.checked })
          }
        />
        <Field label="Port">
          <SpinButton
            value={settings.port}
            min={1024}
            max={65535}
            disabled={serverBusy}
            onChange={(_event, data) => {
              const port = data.value ?? Number(data.displayValue);
              if (Number.isInteger(port) && port >= 1024 && port <= 65535) {
                void window.installer.updateAppSettings(id, { port });
              }
            }}
          />
        </Field>
      </Card>
    </>
  );
}
