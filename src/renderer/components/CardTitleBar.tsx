import { makeStyles, Text, tokens } from '@fluentui/react-components';
import type { ReactNode } from 'react';

const useStyles = makeStyles({
  bar: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalS,
  },
  title: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
  },
  heading: { margin: 0, whiteSpace: 'nowrap' },
  // A badge keeps its text on one line instead of spilling out of its pill.
  badge: { display: 'flex', '& > *': { whiteSpace: 'nowrap' } },
  actions: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
  },
});

/**
 * A Home card's title, an optional status badge, and its actions. When the card is too narrow for
 * one row, the actions move under the title instead of squeezing it.
 */
export function CardTitleBar({
  title,
  badge,
  actions,
}: {
  title: string;
  badge?: ReactNode;
  actions?: ReactNode;
}) {
  const styles = useStyles();
  return (
    <div className={styles.bar}>
      <div className={styles.title}>
        <Text as="h3" size={400} weight="semibold" className={styles.heading}>
          {title}
        </Text>
        {badge && <span className={styles.badge}>{badge}</span>}
      </div>
      {actions && <div className={styles.actions}>{actions}</div>}
    </div>
  );
}
