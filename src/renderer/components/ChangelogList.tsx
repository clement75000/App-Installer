import { Button, Link, makeStyles, Spinner, Text, tokens } from '@fluentui/react-components';
import { ChevronDown16Regular, ChevronRight16Regular } from '@fluentui/react-icons';
import { useId, useState } from 'react';
import type { Changelog } from '../../shared/ipc.ts';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    columnGap: tokens.spacingHorizontalM,
  },
  heading: { margin: 0 },
  toggle: { paddingInline: 0, justifyContent: 'flex-start' },
  // Scrolls on its own. It takes the height the rest of the Home page leaves (about 715px is
  // used), so a long list doesn't make the page scroll at the default window size.
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    boxSizing: 'border-box',
    maxHeight: 'clamp(104px, calc(100vh - 715px), 320px)',
    overflowY: 'auto',
    margin: 0,
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    listStyleType: 'none',
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: tokens.colorNeutralBackground2,
    ':focus-visible': { outline: `2px solid ${tokens.colorStrokeFocus2}` },
  },
  title: { overflowWrap: 'anywhere' },
  muted: { color: tokens.colorNeutralForeground3 },
});

const open = (url: string) => () => void window.installer.openUrl(url);

const countText = (count: number) => `${String(count)} pull request${count === 1 ? '' : 's'}`;

/** The pull requests an update brings or, folded once it is installed, those it brought. */
export function ChangelogList({ changelog }: { changelog: Changelog }) {
  return changelog.kind === 'available' ? (
    <AvailableChanges changelog={changelog} />
  ) : (
    <InstalledChanges changelog={changelog} />
  );
}

function AvailableChanges({ changelog }: { changelog: Changelog }) {
  const styles = useStyles();
  const headingId = useId();
  const { state, pullRequests, truncated } = changelog;
  const count = pullRequests.length;

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      <div className={styles.header}>
        <Text as="h4" className={styles.heading} id={headingId} weight="semibold">
          What&apos;s new{count > 0 && ` (${countText(count)})`}
        </Text>
        <AllChanges changelog={changelog} />
      </div>
      {state === 'loading' && (
        <Spinner size="tiny" labelPosition="after" label="Loading the list of changes…" />
      )}
      {state === 'failed' && (
        <Text className={styles.muted}>Could not load the list of changes.</Text>
      )}
      {state === 'ready' && count === 0 && !truncated && (
        <Text className={styles.muted}>No new pull requests in this build.</Text>
      )}
      <PullRequests changelog={changelog} labelledBy={headingId} />
    </section>
  );
}

/** Only a reminder, so it starts folded and is left out while there is nothing to list. */
function InstalledChanges({ changelog }: { changelog: Changelog }) {
  const styles = useStyles();
  const headingId = useId();
  const [expanded, setExpanded] = useState(false);
  const count = changelog.pullRequests.length;
  if (count === 0) return null;

  return (
    <section className={styles.root} aria-labelledby={headingId}>
      <div className={styles.header}>
        <Button
          id={headingId}
          className={styles.toggle}
          appearance="transparent"
          size="small"
          icon={expanded ? <ChevronDown16Regular /> : <ChevronRight16Regular />}
          aria-expanded={expanded}
          onClick={() => {
            setExpanded(!expanded);
          }}
        >
          Last update: {countText(count)}
        </Button>
        {expanded && <AllChanges changelog={changelog} />}
      </div>
      {expanded && <PullRequests changelog={changelog} labelledBy={headingId} />}
    </section>
  );
}

function AllChanges({ changelog }: { changelog: Changelog }) {
  return <Link onClick={open(changelog.compareUrl)}>All changes on GitHub</Link>;
}

function PullRequests({ changelog, labelledBy }: { changelog: Changelog; labelledBy: string }) {
  const styles = useStyles();
  const { pullRequests, truncated } = changelog;
  return (
    <>
      {pullRequests.length > 0 && (
        <ul className={styles.list} aria-labelledby={labelledBy} tabIndex={0}>
          {pullRequests.map(({ number, title, url }) => (
            <li key={number} className={styles.title}>
              <Link onClick={open(url)}>
                <span className={styles.muted}>#{number}</span> {title}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {truncated && <Text className={styles.muted}>Older changes are on GitHub.</Text>}
    </>
  );
}
