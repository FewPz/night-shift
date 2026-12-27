/** What a pane of glass looks like. */
export interface GlassLook {
  /** Colour of the light that comes through. */
  tint: string;
  /** How much of it stays in the glass, from 0 to 1. */
  dark: number;
  /** Finger marks and wiping streaks, from 0 to 1. */
  smears: number;
}

export const GLASS = {
  facade: { tint: "#9db8bb", dark: 0.3, smears: 0.35 },
  window: { tint: "#b9c9c6", dark: 0.2, smears: 0.5 },
  door: { tint: "#c6d6d2", dark: 0.12, smears: 1 },
  railing: { tint: "#a9cfc0", dark: 0.16, smears: 0.6 },
  screen: { tint: "#20262b", dark: 0.6, smears: 0.8 },
  shard: { tint: "#b4cdc8", dark: 0.35, smears: 1 },
  frosted: { tint: "#dfe8e6", dark: 0.75, smears: 0.3 },
} satisfies Record<string, GlassLook>;
