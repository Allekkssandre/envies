/** Découpage du film, en secondes. L'image et la musique lisent les mêmes repères. */
export const CUE = {
  /** Le lutin agrippe la veste du Krampus. */
  open: 0,
  /** Le tissu se déchire. */
  rip: 9,
  /** Titre. */
  title: 12.5,
  /** Le conseil des Pères Noël. */
  council: 17,
  /** La dernière bataille. */
  battle: 37,
  /** Coupure nette : silence. */
  silence: 55,
  /** Le verdict : les masques tombent. */
  verdict: 57.5,
  /** L'aube, ou la nuit sans fin. */
  dawn: 71,
  /** Les Krampus, puis le podium. */
  epilogue: 81,
  podium: 90,
  /** Joyeux Noël. */
  end: 99,
} as const;

export type SceneKey =
  "open" | "title" | "council" | "battle" | "silence" | "verdict" | "dawn" | "epilogue" | "podium" | "end";

export const SCENES: { key: SceneKey; at: number }[] = [
  { key: "open", at: CUE.open },
  { key: "title", at: CUE.title },
  { key: "council", at: CUE.council },
  { key: "battle", at: CUE.battle },
  { key: "silence", at: CUE.silence },
  { key: "verdict", at: CUE.verdict },
  { key: "dawn", at: CUE.dawn },
  { key: "epilogue", at: CUE.epilogue },
  { key: "podium", at: CUE.podium },
  { key: "end", at: CUE.end },
];

export function sceneAt(t: number): number {
  let i = 0;
  for (let k = 0; k < SCENES.length; k++) if (t >= SCENES[k]!.at) i = k;
  return i;
}

/** Instants de chute des jetons de vote, répartis dans le conseil. */
export function voteTimes(count: number): number[] {
  const start = CUE.council + 6;
  const span = CUE.battle - 2 - start;
  if (count <= 0) return [];
  const gap = Math.min(1.4, span / count);
  return Array.from({ length: count }, (_, i) => start + i * gap);
}

/** Instants où tombent les masques. */
export function maskTimes(count: number): number[] {
  return [CUE.verdict + 3.5, CUE.verdict + 8.5].slice(0, count);
}
