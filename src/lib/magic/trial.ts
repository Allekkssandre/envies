import type { Rng } from "./engine";

// Coup de blizzard : l'épreuve des flocons (docs/14-magie-de-noel.md § Coup de blizzard).
// Une suite de flocons s'allume, de plus en plus longue ; le joueur la reproduit. Une tentative.

/** Nombre de flocons sur le plateau. */
export const TRIAL_PADS = 4;
/** Longueur de la suite à atteindre pour réussir. */
export const TRIAL_LENGTH = 14;

export function trialSequence(rng: Rng): number[] {
  return Array.from({ length: TRIAL_LENGTH }, () => rng(TRIAL_PADS));
}

export const encodeSequence = (sequence: readonly number[]) => sequence.join("");

export function decodeSequence(stored: string): number[] {
  return [...stored].map(Number).filter((n) => Number.isInteger(n) && n >= 0 && n < TRIAL_PADS);
}

/** Réussite : la suite entière, dans l'ordre, sans erreur. */
export function trialPassed(sequence: readonly number[], input: readonly number[]): boolean {
  return (
    sequence.length === TRIAL_LENGTH &&
    input.length === sequence.length &&
    sequence.every((n, i) => input[i] === n)
  );
}

/** Une flamme soufflée : qui la tenait, et quand elle lui avait été confiée. */
export type Blow = { holder: string; receivedAt: string };

/** Indice d'un Père Noël : deux noms dans le désordre, dont celui qui a soufflé. */
export type BlowClue = { names: [string, string]; at: string };

/**
 * L'une des flammes soufflées, et un second nom tiré parmi `candidates` (ni le souffleur, ni
 * le joueur qui reçoit l'indice). `null` s'il n'y a ni souffle ni second nom possible.
 */
export function blowClue(
  blows: readonly Blow[],
  candidates: readonly string[],
  viewer: string,
  rng: Rng,
): BlowClue | null {
  if (!blows.length) return null;
  const blow = blows[rng(blows.length)]!;
  const others = candidates.filter((id) => id !== blow.holder && id !== viewer);
  if (!others.length) return null;
  const decoy = others[rng(others.length)]!;
  const names: [string, string] = rng(2) === 0 ? [blow.holder, decoy] : [decoy, blow.holder];
  return { names, at: blow.receivedAt };
}
