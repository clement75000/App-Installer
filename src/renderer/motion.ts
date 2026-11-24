import { makeStyles, tokens } from '@fluentui/react-components';

/** A short fade-and-rise for content that appears. Disabled when the system asks for less motion. */
export const enter = {
  animationName: {
    from: { opacity: 0, transform: 'translateY(6px)' },
    to: { opacity: 1, transform: 'translateY(0)' },
  },
  animationDuration: tokens.durationNormal,
  animationTimingFunction: tokens.curveDecelerateMid,
  animationFillMode: 'both',
  '@media (prefers-reduced-motion: reduce)': { animationName: 'none' },
} as const;

/** Rounded, slightly raised surface for every card. */
export const surface = {
  borderRadius: tokens.borderRadiusXLarge,
  padding: tokens.spacingHorizontalL,
  boxShadow: tokens.shadow4,
  transitionProperty: 'box-shadow',
  transitionDuration: tokens.durationNormal,
  ':hover': { boxShadow: tokens.shadow8 },
} as const;

/** For pages whose only styling is the card surface. */
export const useSurfaceStyles = makeStyles({ card: { ...surface } });
