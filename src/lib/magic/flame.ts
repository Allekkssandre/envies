import type { Role } from "./engine";

// La flamme (docs/14-magie-de-noel.md § La flamme et le Miracle) : règles pures.
// Après la Nuit des Krampus, les lutins confient les premières flammes. Chacun peut allumer sa
// bougie puis confier la flamme à une seule autre personne. Un Krampus peut la souffler.
// Si la Magie s'éteint, chaque bougie allumée la rallume d'un point à la révélation.

export type Flame = {
  holder: string;
  /** Qui l'a confiée ; `null` pour une première flamme, confiée par les lutins. */
  giver: string | null;
  litRound: number | null;
  blownRound: number | null;
  passedTo: string | null;
  /** Bougie allumée puis soufflée par un Krampus lors d'un coup de blizzard. */
  snuffed?: boolean;
  /** Quand la flamme a été confiée à `holder`. */
  receivedAt?: string;
};

export type FlameState = "received" | "lit" | "blown";

export const flameState = (f: Flame): FlameState =>
  f.blownRound !== null ? "blown" : f.litRound !== null ? "lit" : "received";

/** Nombre de premières flammes confiées par les lutins quand personne n'est épargné. */
export const FIRST_FLAMES = 2;

/**
 * Peut recevoir une flamme : quelqu'un d'autre, qui n'en a pas encore eu, et qui peut encore
 * agir (pas un Krampus démasqué).
 */
export function flameTargets(
  players: readonly { id: string; role: Role; out: boolean }[],
  flames: readonly Flame[],
  me: string,
): string[] {
  const holders = new Set(flames.map((f) => f.holder));
  return players
    .filter((p) => p.id !== me && !holders.has(p.id) && !(p.out && p.role === "gr"))
    .map((p) => p.id);
}

/** Bougies allumées en tout, et flammes soufflées pendant la semaine `round`. */
export function flameStats(flames: readonly Flame[], round: number): { lit: number; blown: number } {
  return {
    lit: flames.filter((f) => flameState(f) === "lit").length,
    blown: flames.filter((f) => f.blownRound === round).length,
  };
}

/** Le Miracle : chaque bougie rallume un point de Magie, sans dépasser la Magie de départ. */
export const miracleMagic = (lit: number, startMagic: number) => Math.min(startMagic, lit);
