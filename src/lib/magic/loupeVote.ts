// Loupe collective : une Loupe pas jouée à temps passe au vote de tous les joueurs. Chacun
// désigne deux joueurs ; la Loupe examine les deux plus désignés, ex aequo compris.

export type LoupeBallot = { voter: string; targets: readonly string[] };

/** Joueurs examinés : ceux qui ont au moins autant de voix que le deuxième plus désigné. */
export function loupeVoteTargets(ballots: readonly LoupeBallot[]): {
  targets: string[];
  counts: Record<string, number>;
} {
  const counts: Record<string, number> = {};
  for (const b of ballots) for (const t of new Set(b.targets)) counts[t] = (counts[t] ?? 0) + 1;
  const sorted = Object.values(counts).sort((a, b) => b - a);
  if (!sorted.length) return { targets: [], counts };
  const cutoff = sorted[1] ?? sorted[0]!;
  const targets = Object.keys(counts)
    .filter((id) => counts[id]! >= cutoff)
    .sort((a, b) => counts[b]! - counts[a]! || a.localeCompare(b));
  return { targets, counts };
}
