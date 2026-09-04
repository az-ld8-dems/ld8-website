/**
 * Breakpoint values, mirrored from src/styles/tokens.css.
 *
 * CSS custom properties can't be used inside `@media` conditions, so the literal
 * values are repeated in the stylesheets. This module is the reference for any
 * JS that needs them (e.g. `matchMedia`).
 */
export const breakpoints = {
  sm: '30em', //  480px
  md: '48em', //  768px
  lg: '64em', // 1024px
  xl: '80em', // 1280px
} as const;

export type Breakpoint = keyof typeof breakpoints;
