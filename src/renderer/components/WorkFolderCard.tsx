import {
  Button,
  Card,
  makeStyles,
  MessageBar,
  MessageBarBody,
  Text,
  tokens,
} from '@fluentui/react-components';
import { DocumentArrowDown20Regular, FolderOpen20Regular } from '@fluentui/react-icons';
import type { AppStatus, WorkFolderStatus } from '../../shared/ipc.ts';
import { surface } from '../motion.ts';
import { CardTitleBar } from './CardTitleBar.tsx';
import { FolderPath } from './FolderPath.tsx';

const useStyles = makeStyles({
  card: { ...surface },
  hint: { color: tokens.colorNeutralForeground2 },
});

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * An MSFS add-on's work folder: opens it, and copies downloaded files into its inbox, which the
 * in-game panel can't do (it can't reach the person's files).
 */
export function WorkFolderCard({ app, folder }: { app: AppStatus; folder: WorkFolderStatus }) {
  const styles = useStyles();
  const types = folder.extensions.map((e) => `.${e}`).join(' and ');
  return (
    <Card className={styles.card}>
      <CardTitleBar
        title={capital(folder.noun)}
        actions={
          <>
            <Button
              appearance="primary"
              icon={<DocumentArrowDown20Regular />}
              onClick={() => void window.installer.importIntoWorkFolder(app.id)}
            >
              Import {folder.noun}…
            </Button>
            <Button
              appearance="subtle"
              icon={<FolderOpen20Regular />}
              disabled={!folder.path}
              onClick={() => void window.installer.openWorkFolder(app.id)}
            >
              Open folder
            </Button>
          </>
        }
      />
      {folder.path ? (
        <>
          <FolderPath path={folder.path} />
          <Text className={styles.hint}>
            Copies downloaded {types} files into this folder&apos;s {folder.inbox}. Then, in the
            simulator, choose <Text weight="semibold">Import {folder.inbox} files</Text> in{' '}
            {app.name}.
          </Text>
        </>
      ) : (
        <Text className={styles.hint}>
          {app.name} makes its folder the first time it runs: start the simulator once with it
          installed.
        </Text>
      )}
      {folder.message && (
        <MessageBar intent={folder.message.ok ? 'success' : 'warning'}>
          <MessageBarBody>{folder.message.text}</MessageBarBody>
        </MessageBar>
      )}
    </Card>
  );
}
