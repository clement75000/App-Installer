import {
  Avatar,
  makeStyles,
  mergeClasses,
  Text,
  tokens,
  createFocusOutlineStyle,
} from '@fluentui/react-components';
import { Info20Regular, Settings20Regular } from '@fluentui/react-icons';
import type { ReactNode } from 'react';
import type { AppStatus, InstallerStatus } from '../../shared/ipc.ts';

export type View = 'app' | 'settings' | 'about';

const useStyles = makeStyles({
  sidebar: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalL,
    padding: `${tokens.spacingVerticalXL} ${tokens.spacingHorizontalM}`,
    backgroundColor: tokens.colorNeutralBackground1,
    borderRight: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    overflowY: 'auto',
  },
  title: { padding: `0 ${tokens.spacingHorizontalM}` },
  section: {
    padding: `0 ${tokens.spacingHorizontalM}`,
    color: tokens.colorNeutralForeground3,
    textTransform: 'uppercase',
    letterSpacing: '0.06em',
  },
  list: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXXS,
    margin: 0,
    padding: 0,
    listStyleType: 'none',
  },
  item: {
    position: 'relative',
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
    width: '100%',
    minHeight: '44px',
    padding: `${tokens.spacingVerticalS} ${tokens.spacingHorizontalM}`,
    border: 'none',
    borderRadius: tokens.borderRadiusLarge,
    backgroundColor: 'transparent',
    color: tokens.colorNeutralForeground2,
    fontFamily: tokens.fontFamilyBase,
    fontSize: tokens.fontSizeBase300,
    textAlign: 'start',
    cursor: 'pointer',
    transitionProperty: 'background-color, color',
    transitionDuration: tokens.durationFaster,
    ':hover': {
      backgroundColor: tokens.colorNeutralBackground1Hover,
      color: tokens.colorNeutralForeground1,
    },
    ':active': { backgroundColor: tokens.colorNeutralBackground1Pressed },
    '::before': {
      content: '""',
      position: 'absolute',
      left: '2px',
      top: '50%',
      width: '3px',
      height: '0',
      borderRadius: tokens.borderRadiusCircular,
      backgroundColor: tokens.colorCompoundBrandStroke,
      transform: 'translateY(-50%)',
      transitionProperty: 'height',
      transitionDuration: tokens.durationNormal,
      transitionTimingFunction: tokens.curveDecelerateMid,
    },
    ...createFocusOutlineStyle(),
  },
  current: {
    backgroundColor: tokens.colorNeutralBackground1Selected,
    color: tokens.colorNeutralForeground1,
    fontWeight: tokens.fontWeightSemibold,
    '::before': { height: '20px' },
  },
  label: { flexGrow: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  text: { display: 'flex', flexDirection: 'column', minWidth: 0, flexGrow: 1 },
  status: {
    display: 'flex',
    alignItems: 'center',
    gap: tokens.spacingHorizontalXS,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightRegular,
    color: tokens.colorNeutralForeground3,
  },
  dot: {
    width: '6px',
    height: '6px',
    flexShrink: 0,
    borderRadius: tokens.borderRadiusCircular,
    backgroundColor: 'currentColor',
  },
  running: { color: tokens.colorPaletteGreenForeground1 },
  update: { color: tokens.colorBrandForeground1 },
  footer: {
    marginTop: 'auto',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
  },
  version: { padding: `0 ${tokens.spacingHorizontalM}`, color: tokens.colorNeutralForeground3 },
});

type Status = { text: string; tone?: 'running' | 'update' };

function appStatus(app: AppStatus): Status {
  if (app.server.state === 'running') return { text: 'Running', tone: 'running' };
  if (!app.installed.current) return { text: 'Not installed' };
  if (app.latest && app.latest.version !== app.installed.current.version) {
    return { text: 'Update available', tone: 'update' };
  }
  return { text: `Version ${app.installed.current.version}` };
}

function NavItem({
  current,
  onClick,
  children,
}: {
  current: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  const styles = useStyles();
  return (
    <button
      type="button"
      className={mergeClasses(styles.item, current && styles.current)}
      aria-current={current ? 'page' : undefined}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

export function Sidebar({
  status,
  view,
  onSelectApp,
  onOpenSettings,
  onOpenAbout,
}: {
  status: InstallerStatus;
  view: View;
  onSelectApp: (appId: string) => void;
  onOpenSettings: () => void;
  onOpenAbout: () => void;
}) {
  const styles = useStyles();
  return (
    <nav className={styles.sidebar} aria-label="Apps">
      <Text as="h1" size={500} weight="semibold" className={styles.title}>
        {status.productName}
      </Text>
      <Text size={100} weight="semibold" className={styles.section}>
        Apps
      </Text>
      <ul className={styles.list}>
        {status.apps.map((app) => {
          const state = appStatus(app);
          return (
            <li key={app.id}>
              <NavItem
                current={view === 'app' && app.id === status.selectedApp}
                onClick={() => {
                  onSelectApp(app.id);
                }}
              >
                <Avatar name={app.name} size={32} shape="square" color="colorful" aria-hidden />
                <span className={styles.text}>
                  <span className={styles.label}>{app.name}</span>
                  <span className={mergeClasses(styles.status, state.tone && styles[state.tone])}>
                    <span className={styles.dot} />
                    <span className={styles.label}>{state.text}</span>
                  </span>
                </span>
              </NavItem>
            </li>
          );
        })}
      </ul>
      <div className={styles.footer}>
        <NavItem current={view === 'settings'} onClick={onOpenSettings}>
          <Settings20Regular />
          <span className={styles.label}>Installer settings</span>
        </NavItem>
        <NavItem current={view === 'about'} onClick={onOpenAbout}>
          <Info20Regular />
          <span className={styles.label}>About</span>
        </NavItem>
        <Text size={200} className={styles.version}>
          Version {status.installerVersion}
        </Text>
      </div>
    </nav>
  );
}
