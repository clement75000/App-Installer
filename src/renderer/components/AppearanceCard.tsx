import {
  Card,
  CardHeader,
  createFocusOutlineStyle,
  Field,
  makeStyles,
  mergeClasses,
  Tab,
  TabList,
  Text,
  tokens,
} from '@fluentui/react-components';
import { Checkmark16Filled } from '@fluentui/react-icons';
import { useSurfaceStyles } from '../motion.ts';
import { ACCENT_LIST, ACCENTS, accentSwatch, setAppearance, useAppearance } from '../theme.ts';

const useStyles = makeStyles({
  swatches: { display: 'flex', gap: tokens.spacingHorizontalL, flexWrap: 'wrap' },
  option: {
    display: 'flex',
    flexDirection: 'column',
    alignItems: 'center',
    gap: tokens.spacingVerticalXS,
    padding: 0,
    border: 'none',
    background: 'none',
    color: tokens.colorNeutralForeground2,
    fontFamily: tokens.fontFamilyBase,
    cursor: 'pointer',
    ...createFocusOutlineStyle(),
  },
  swatch: {
    display: 'grid',
    placeItems: 'center',
    width: '40px',
    height: '40px',
    borderRadius: tokens.borderRadiusCircular,
    color: tokens.colorNeutralForegroundOnBrand,
    boxShadow: tokens.shadow4,
    outline: `${tokens.strokeWidthThick} solid transparent`,
    outlineOffset: '2px',
    transitionProperty: 'transform, outline-color',
    transitionDuration: tokens.durationFaster,
    ':hover': { transform: 'scale(1.08)' },
  },
  selected: { outlineColor: tokens.colorNeutralForeground1 },
});

export function AppearanceCard() {
  const surfaceStyles = useSurfaceStyles();
  const styles = useStyles();
  const { mode, accent } = useAppearance();

  return (
    <Card className={surfaceStyles.card}>
      <CardHeader header={<Text weight="semibold">Appearance</Text>} />
      <Field label="Theme">
        <TabList
          appearance="subtle-circular"
          selectedValue={mode}
          onTabSelect={(_event, data) => {
            if (data.value === 'system' || data.value === 'light' || data.value === 'dark') {
              setAppearance({ mode: data.value });
            }
          }}
        >
          <Tab value="system">System</Tab>
          <Tab value="light">Light</Tab>
          <Tab value="dark">Dark</Tab>
        </TabList>
      </Field>
      <Field label="Accent colour">
        <div className={styles.swatches} role="radiogroup" aria-label="Accent colour">
          {ACCENT_LIST.map((option) => {
            const selected = option === accent;
            return (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={selected}
                className={styles.option}
                onClick={() => {
                  setAppearance({ accent: option });
                }}
              >
                <span
                  className={mergeClasses(styles.swatch, selected && styles.selected)}
                  style={{ backgroundColor: accentSwatch(option) }}
                >
                  {selected && <Checkmark16Filled />}
                </span>
                <Text size={200}>{ACCENTS[option].label}</Text>
              </button>
            );
          })}
        </div>
      </Field>
    </Card>
  );
}
