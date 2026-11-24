import { Badge, Button, makeStyles, Spinner, Text, tokens } from '@fluentui/react-components';
import type { Prerequisite, PrerequisiteFix, PrerequisiteState } from '../../core/prerequisites.ts';

const useStyles = makeStyles({
  row: {
    listStyleType: 'none',
    display: 'grid',
    gridTemplateColumns: '1fr auto',
    gap: tokens.spacingHorizontalM,
    alignItems: 'center',
    padding: `${tokens.spacingVerticalS} 0`,
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  text: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXXS },
  title: { display: 'flex', gap: tokens.spacingHorizontalS, alignItems: 'center' },
  detail: { color: tokens.colorNeutralForeground2, overflowWrap: 'anywhere' },
  // Same fixed height as the card's "Check again" button, which carries an icon.
  fix: { height: '32px', minWidth: '136px', whiteSpace: 'nowrap' },
});

const BADGES: Record<
  PrerequisiteState,
  { text: string; color: 'success' | 'warning' | 'danger' | 'informative' }
> = {
  ok: { text: 'OK', color: 'success' },
  warning: { text: 'Needs attention', color: 'warning' },
  missing: { text: 'Missing', color: 'danger' },
  info: { text: 'Note', color: 'informative' },
};

export function PrerequisiteRow({
  appId,
  item,
  fixing,
}: {
  appId: string;
  item: Prerequisite;
  fixing: PrerequisiteFix | undefined;
}) {
  const styles = useStyles();
  const badge = BADGES[item.state];
  const fix = item.fix;
  const running = fix !== undefined && fixing === fix.kind;

  return (
    <li className={styles.row}>
      <div className={styles.text}>
        <div className={styles.title}>
          <Text weight="semibold">{item.title}</Text>
          <Badge color={badge.color} appearance="tint">
            {badge.text}
          </Badge>
        </div>
        <Text className={styles.detail}>{item.detail}</Text>
      </div>
      {fix && (
        <Button
          className={styles.fix}
          appearance={item.state === 'ok' || item.state === 'info' ? 'secondary' : 'primary'}
          disabled={fixing !== undefined}
          {...(running ? { icon: <Spinner size="tiny" /> } : {})}
          aria-label={`${fix.label}: ${item.title}`}
          onClick={() => void window.installer.fixPrerequisite(appId, fix.kind)}
        >
          {fix.label}
        </Button>
      )}
    </li>
  );
}
