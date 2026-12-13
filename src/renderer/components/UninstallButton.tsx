import {
  Button,
  Checkbox,
  Dialog,
  DialogActions,
  DialogBody,
  DialogContent,
  DialogSurface,
  DialogTitle,
  DialogTrigger,
  Text,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { AppStatus } from '../../shared/ipc.ts';

/** Asks for confirmation, then removes the app (and, if ticked, its data). */
export function UninstallButton({ app, disabled }: { app: AppStatus; disabled: boolean }) {
  const [keepData, setKeepData] = useState(true);
  return (
    <Dialog
      onOpenChange={(_event, data) => {
        if (data.open) setKeepData(true);
      }}
    >
      <DialogTrigger disableButtonEnhancement>
        <Button disabled={disabled}>Uninstall</Button>
      </DialogTrigger>
      <DialogSurface>
        <DialogBody>
          <DialogTitle>Uninstall {app.name}?</DialogTitle>
          <DialogContent>
            {app.kind === 'msfs-community' ? (
              <Text block>
                This removes {app.name} from the MSFS Community folder and deletes its installed
                versions. Close the simulator first.
              </Text>
            ) : (
              <Text block>
                This stops {app.name} and deletes its installed versions. If a firewall rule was
                added, Windows asks for administrator permission to remove it.
              </Text>
            )}
            {app.kind === 'node-server' && (
              <Checkbox
                checked={keepData}
                onChange={(_event, data) => {
                  setKeepData(data.checked === true);
                }}
                label="Keep my data (paired devices, settings and caches) for a later reinstall"
              />
            )}
          </DialogContent>
          <DialogActions>
            <DialogTrigger disableButtonEnhancement>
              <Button appearance="secondary">Cancel</Button>
            </DialogTrigger>
            <DialogTrigger disableButtonEnhancement>
              <Button
                appearance="primary"
                onClick={() => void window.installer.uninstall(app.id, keepData)}
              >
                Uninstall
              </Button>
            </DialogTrigger>
          </DialogActions>
        </DialogBody>
      </DialogSurface>
    </Dialog>
  );
}
