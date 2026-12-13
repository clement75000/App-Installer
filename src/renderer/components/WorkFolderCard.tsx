import {
  Button,
  Card,
  CardHeader,
  makeStyles,
  MessageBar,
  MessageBarBody,
  Text,
  tokens,
} from '@fluentui/react-components';
import { DocumentArrowDown20Regular, FolderOpen20Regular } from '@fluentui/react-icons';
import type { AppStatus, WorkFolderStatus } from '../../shared/ipc.ts';
import { surface } from '../motion.ts';

const useStyles = makeStyles({
  card: { ...surface },
  actions: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalM },
  path: { fontFamily: tokens.fontFamilyMonospace, wordBreak: 'break-all' },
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
      <CardHeader
        header={
          <Text size={400} weight="semibold">
            {capital(folder.noun)}
          </Text>
        }
        action={
          <div className={styles.actions}>
            <Button
              appearance="primary"
              icon={<DocumentArrowDown20Regular />}
              onClick={() => void window.installer.importIntoWorkFolder(app.id)}
            >
              Import file…
            </Button>
            <Button
              appearance="subtle"
              icon={<FolderOpen20Regular />}
              disabled={!folder.path}
              onClick={() => void window.installer.openWorkFolder(app.id)}
            >
              Open {folder.noun} folder
            </Button>
          </div>
        }
      />
      {folder.path ? (
        <Text>
          Import file… copies {types} files into the {folder.inbox} folder of{' '}
          <span className={styles.path}>{folder.path}</span>. Then, in the simulator, choose Import{' '}
          {folder.inbox} files in {app.name}.
        </Text>
      ) : (
        <Text>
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
