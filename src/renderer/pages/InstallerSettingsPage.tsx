import {
  Badge,
  Button,
  Card,
  CardHeader,
  Field,
  Input,
  Link,
  makeStyles,
  Text,
  tokens,
} from '@fluentui/react-components';
import { useState } from 'react';
import type { InstallerStatus } from '../../shared/ipc.ts';
import { TOKEN_HELP_URL } from '../../shared/links.ts';
import { CommunityFolderCard } from '../components/CommunityFolderCard.tsx';
import { AppearanceCard } from '../components/AppearanceCard.tsx';
import { SelfUpdateCard } from '../components/SelfUpdateCard.tsx';
import { useSurfaceStyles } from '../motion.ts';

const useStyles = makeStyles({
  repos: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  repo: { display: 'flex', alignItems: 'center', gap: tokens.spacingHorizontalS },
  repoUrl: { flexGrow: 1, minWidth: 0, fontFamily: tokens.fontFamilyMonospace },
  row: { display: 'flex', gap: tokens.spacingHorizontalM, alignItems: 'end', flexWrap: 'wrap' },
});

/** Settings shared by every app: installer updates, appearance, the MSFS Community folder and the GitHub token, shown while a releases repository is private. */
export function InstallerSettingsPage({ status }: { status: InstallerStatus }) {
  const surfaceStyles = useSurfaceStyles();
  const styles = useStyles();
  const [token, setToken] = useState('');

  const save = async () => {
    await window.installer.setToken(token);
    setToken('');
    await Promise.all(status.apps.map((app) => window.installer.checkForUpdates(app.id)));
  };

  return (
    <>
      <SelfUpdateCard status={status} />
      <AppearanceCard />
      <CommunityFolderCard community={status.community} />
      <Card className={surfaceStyles.card}>
        <CardHeader
          header={<Text weight="semibold">Builds source</Text>}
          description="The GitHub repository the installer downloads builds from."
        />
        <div className={styles.repos}>
          {status.releaseRepos.map((repo) => (
            <div key={repo.url} className={styles.repo}>
              <Input
                className={styles.repoUrl}
                readOnly
                value={repo.url}
                aria-label="Builds repository"
              />
              {repo.visibility === undefined ? (
                <Badge appearance="tint" color="subtle">
                  Checking…
                </Badge>
              ) : (
                <Badge
                  appearance="tint"
                  color={repo.visibility === 'public' ? 'success' : 'warning'}
                >
                  {repo.visibility === 'public' ? 'Public' : 'Private'}
                </Badge>
              )}
            </div>
          ))}
        </div>
      </Card>
      {status.tokenNeeded && (
        <Card className={surfaceStyles.card}>
          <CardHeader
            header={<Text weight="semibold">GitHub access</Text>}
            description="Private builds need a GitHub token that can read the repositories they are published in. It is stored encrypted for your Windows account and used for every app."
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
            <Button appearance="primary" disabled={!token.trim()} onClick={() => void save()}>
              Save token
            </Button>
            {status.hasToken && (
              <Button onClick={() => void window.installer.setToken(null)}>Remove token</Button>
            )}
          </div>
        </Card>
      )}
    </>
  );
}
