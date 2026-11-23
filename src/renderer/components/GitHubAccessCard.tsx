import {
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
import type { AppStatus } from '../../shared/ipc.ts';
import { TOKEN_HELP_URL } from '../../shared/links.ts';

const useStyles = makeStyles({
  row: { display: 'flex', gap: tokens.spacingHorizontalM, alignItems: 'end', flexWrap: 'wrap' },
});

/** The GitHub token used to download this app's builds while they are private. */
export function GitHubAccessCard({ app }: { app: AppStatus }) {
  const styles = useStyles();
  const [token, setToken] = useState('');

  return (
    <Card>
      <CardHeader
        header={<Text weight="semibold">GitHub access</Text>}
        description={`While ${app.name} builds are private, a GitHub token that can read them is needed. It is used for this app only and stored encrypted for your Windows account.`}
      />
      <Text>
        {app.hasToken ? 'A token is saved.' : 'No token saved.'}{' '}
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
            void window.installer.setToken(app.id, token);
            setToken('');
          }}
        >
          Save token
        </Button>
        {app.hasToken && (
          <Button onClick={() => void window.installer.setToken(app.id, null)}>Remove token</Button>
        )}
      </div>
    </Card>
  );
}
