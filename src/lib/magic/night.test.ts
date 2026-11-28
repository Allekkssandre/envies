import { describe, expect, it } from "vitest";
import {
  NIGHT_ROUND,
  ROUNDS,
  SABOTAGE,
  inGameAt,
  nightOfKrampus,
  playerPoints,
  resolveRound,
  roleAt,
  type Player,
  type Rng,
  type Vote,
} from "./engine";

// La Nuit des Krampus (fin de la semaine 3) : recrutement, projection, rôle semaine par
// semaine, et la partie réelle rejouée de la semaine 3 à la fin dans tous les cas de figure.

const random: Rng = (max) => Math.floor(Math.random() * max);

/**
 * Douze joueurs dans la situation de la vraie partie, sans les vrais noms ni les vrais rôles :
 * un Père Noël démasqué en semaine 1 (a2), un Krampus en semaine 2 (k1), deux Krampus cachés.
 * a1 et a2 sont épargnés par la nuit.
 */
function realGame(): (Player & { outRound: number | null })[] {
  const ids = ["a1", "p2", "p3", "p4", "p5", "p6", "p7", "a2", "p9", "k1", "k2", "k3"];
  const krampus = new Set(["k1", "k2", "k3"]);
  return ids.map((id) => ({
    id,
    role: krampus.has(id) ? "gr" : "pn",
    out: id === "a2" || id === "k1",
    outRound: id === "a2" ? 1 : id === "k1" ? 2 : null,
  }));
}
const SPARED = new Set(["a1", "a2"]);

describe("la Nuit des Krampus", () => {
  it("recrute assez de Pères Noël pour menacer la Magie, jamais les épargnés ni les démasqués", () => {
    for (let k = 0; k < 500; k++) {
      const players = realGame();
      const night = nightOfKrampus(players, 9, NIGHT_ROUND, SPARED, random);
      expect(night.recruits.length).toBeGreaterThanOrEqual(1);
      for (const id of night.recruits) {
        expect(SPARED.has(id)).toBe(false);
        const p = players.find((x) => x.id === id)!;
        expect(p.role).toBe("pn");
        expect(p.out).toBe(false);
      }
      // 8 Pères Noël cachés dont a1 : 7 recrutables, au plus 3.
      expect(night.recruits.length).toBeLessThanOrEqual(3);
      expect(new Set(night.recruits).size).toBe(night.recruits.length);
    }
  });

  it("projection : Magie moins le sabotage des Krampus cachés sur les semaines restantes", () => {
    const night = nightOfKrampus(realGame(), 9, NIGHT_ROUND, SPARED, random);
    expect(night.hidden).toBe(2 + night.recruits.length);
    expect(night.projection).toBe(Math.max(0, 9 - night.hidden * SABOTAGE * (ROUNDS - NIGHT_ROUND)));
  });

  it("au moins une recrue même si la Magie est déjà menacée, aucune s'il n'y a personne à recruter", () => {
    expect(nightOfKrampus(realGame(), 2, NIGHT_ROUND, SPARED, random).recruits).toHaveLength(1);
    const lonely: Player[] = [
      { id: "a", role: "pn", out: false },
      { id: "b", role: "gr", out: false },
    ];
    expect(nightOfKrampus(lonely, 9, NIGHT_ROUND, new Set(["a"]), random).recruits).toHaveLength(0);
  });

  it("rôle semaine par semaine : Père Noël avant la nuit, Krampus après", () => {
    const recruit = { role: "gr" as const, since: NIGHT_ROUND + 1 };
    expect(roleAt(recruit, 3)).toBe("pn");
    expect(roleAt(recruit, 4)).toBe("gr");
    expect(roleAt({ role: "gr" }, 1)).toBe("gr");
    expect(roleAt({ role: "pn", since: null }, 5)).toBe("pn");
  });

  it("un Krampus démasqué revenu en jeu : Krampus avant la nuit, Père Noël après, absent entre-temps", () => {
    const back = { role: "pn" as const, since: NIGHT_ROUND + 1, caught: 2, outRound: null };
    expect(roleAt(back, 2)).toBe("gr");
    expect(roleAt(back, 4)).toBe("pn");
    expect([1, 2, 3, 4, 5].map((r) => inGameAt(back, r))).toEqual([true, true, false, true, true]);
    // Démasqué à nouveau en semaine 5, Père Noël cette fois.
    const again = { ...back, outRound: 5 };
    expect([4, 5].map((r) => inGameAt(again, r))).toEqual([true, true]);
    // Démasqué la semaine même de la nuit : aucun trou.
    const late = { role: "pn" as const, since: 4, caught: 3, outRound: null };
    expect([3, 4].map((r) => inGameAt(late, r))).toEqual([true, true]);
  });
});

describe("points après la nuit : rien de rétroactif", () => {
  it("un recruté garde ses points de Père Noël et ses désignations passées ne deviennent pas du flair", () => {
    const players = [
      { id: "r", role: "gr" as const, outRound: null, since: 4 },
      { id: "p", role: "pn" as const, outRound: null },
      { id: "k", role: "gr" as const, outRound: null },
    ];
    const rounds = [
      {
        round: 1,
        votes: [
          { voter: "p", target: "r" },
          { voter: "r", target: "k" },
        ],
      },
      { round: 4, votes: [{ voter: "p", target: "r" }] },
    ];
    const points = playerPoints(players, rounds);
    // Semaine 1 : p a désigné r, alors Père Noël : pas de flair. Semaine 4 : r est Krampus, flair.
    expect(points.get("p")).toEqual([{ kind: "flair", round: 4, points: 2, target: "r" }]);
    // r : flair en semaine 1 (il désignait un Krampus en Père Noël), camouflage seulement en 4.
    expect(points.get("r")!.map((l) => `${l.kind}${l.round}`)).toEqual(["flair1", "camouflage4"]);
  });
});

describe("points d'un Krampus revenu en jeu : l'histoire ne change pas", () => {
  it("son démasquage rapporte toujours, puis il joue en Père Noël", () => {
    const players = [
      { id: "k1", role: "pn" as const, outRound: null, since: 4, caught: 2 },
      { id: "p", role: "pn" as const, outRound: null },
      { id: "q", role: "pn" as const, outRound: null },
      { id: "k2", role: "gr" as const, outRound: null },
    ];
    const rounds = [
      { round: 1, votes: [{ voter: "k1", target: "p" }] },
      {
        round: 2,
        votes: [
          { voter: "p", target: "k1" },
          { voter: "q", target: "k1" },
        ],
      },
      // Hors jeu en semaine 3 : sa désignation ne compte pas.
      { round: 3, votes: [{ voter: "k1", target: "k2" }] },
      { round: 4, votes: [{ voter: "k1", target: "k2" }] },
    ];
    const points = playerPoints(players, rounds);
    expect(points.get("p")!.map((l) => `${l.kind}${l.round}`)).toEqual(["flair2", "catch2"]);
    expect(points.get("k1")!.map((l) => `${l.kind}${l.round}`)).toEqual(["camouflage1", "caught2", "flair4"]);
    expect(points.get("k2")!.map((l) => `${l.kind}${l.round}`)).toEqual([
      "camouflage1",
      "camouflage2",
      "camouflage3",
      "camouflage4",
    ]);
  });
});

describe("une partie comme la vraie, de la semaine 3 à la fin", () => {
  type Outcome = "k2" | "k3" | "innocent" | "none";

  /** Joue la semaine 3 avec une issue imposée, la nuit, puis deux semaines de votes au hasard. */
  function play(outcome: Outcome, voteRate: number) {
    let players: (Player & { outRound: number | null })[] = realGame();
    let magic = 8;
    const startMagic = 12;
    const votesFor = (target: string): Vote[] =>
      ["a1", "p2", "p3"].filter((v) => v !== target).map((voter) => ({ voter, target }));
    const r3 = resolveRound({
      round: 3,
      magic,
      startMagic,
      players,
      votes: outcome === "none" ? [] : votesFor(outcome === "innocent" ? "p7" : outcome),
    });
    magic = r3.after;
    players = players.map((p) => (p.id === r3.unmasked ? { ...p, out: true, outRound: 3 } : p));
    const night = nightOfKrampus(players, magic, 3, SPARED, random);
    const returned = players.filter((p) => p.out && p.role === "gr").map((p) => p.id);
    players = players.map((p) =>
      night.recruits.includes(p.id)
        ? { ...p, role: "gr", since: 4 }
        : returned.includes(p.id)
          ? { ...p, role: "pn", since: 4, caught: p.outRound, out: false, outRound: null }
          : p,
    );
    const trace = [magic];
    let end = r3.end;
    for (let round = 4; round <= ROUNDS && !end; round++) {
      const voters = players.filter((p) => !(p.out && p.role === "gr") && Math.random() < voteRate);
      const targets = players.filter((p) => !p.out);
      const votes = voters.flatMap((v) => {
        const options = targets.filter((t) => t.id !== v.id);
        return options.length ? [{ voter: v.id, target: options[random(options.length)]!.id }] : [];
      });
      const res = resolveRound({ round, magic, startMagic, players, votes });
      magic = res.after;
      end = res.end;
      players = players.map((p) => (p.id === res.unmasked ? { ...p, out: true, outRound: round } : p));
      trace.push(magic);
    }
    return { night, trace, magic, end, players, returned };
  }

  it("dans tous les cas, la Magie ne s'éteint jamais pendant la semaine 4", () => {
    for (const outcome of ["k2", "k3", "innocent", "none"] as const) {
      for (let k = 0; k < 400; k++) {
        const { trace, players, night, returned } = play(outcome, Math.random());
        // Les Krampus démasqués reviennent, jamais recrutés la même nuit.
        expect(returned).toEqual(outcome === "k2" || outcome === "k3" ? ["k1", outcome] : ["k1"]);
        for (const id of returned) expect(night.recruits).not.toContain(id);
        // trace[1] : Magie à la fin de la semaine 4.
        expect(trace[1]).toBeGreaterThan(0);
        expect(players.find((p) => p.id === "a1")!.role).toBe("pn");
        expect(players.find((p) => p.id === "a2")!.role).toBe("pn");
      }
    }
  });

  it("la menace est réelle : sans démasquage, la Magie tombe à zéro ou presque", () => {
    for (const outcome of ["k2", "k3", "innocent", "none"] as const) {
      const { night, trace } = play(outcome, 0);
      expect(night.projection).toBeLessThanOrEqual(1);
      expect(trace.at(-1)).toBe(night.projection);
    }
  });
});
