import { describe, expect, it } from "vitest";
import {
  NIGHT_ROUND,
  ROUNDS,
  SABOTAGE,
  inGameAt,
  nightMagic,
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

describe("la Magie emportée par les Krampus à la Nuit", () => {
  it("tombe à 2 × (Krampus cachés) − 4, jamais plus haut qu'avant, au moins 1", () => {
    expect(nightMagic(9, 4)).toBe(4);
    expect(nightMagic(6, 3)).toBe(2);
    expect(nightMagic(5, 3)).toBe(2);
    expect(nightMagic(3, 5)).toBe(3);
    expect(nightMagic(9, 2)).toBe(1);
  });
});

describe("une semaine jouée Magie éteinte", () => {
  const players: Player[] = [
    { id: "a", role: "pn", out: false },
    { id: "b", role: "pn", out: false },
    { id: "c", role: "pn", out: false },
    { id: "d", role: "pn", out: false },
    { id: "k", role: "gr", out: false },
    { id: "j", role: "gr", out: false },
  ];
  const on = (target: string): Vote[] =>
    ["a", "b", "c"].filter((v) => v !== target).map((voter) => ({ voter, target }));

  it("démasquer un Krampus ne rallume rien, et la partie va jusqu'à la dernière semaine", () => {
    const four = resolveRound({ round: 4, magic: 0, startMagic: 9, players, votes: on("k"), dark: true });
    expect([four.unmasked, four.after, four.accusation, four.sabotage, four.end]).toEqual([
      "k",
      0,
      0,
      0,
      null,
    ]);
    const five = resolveRound({ round: 5, magic: 0, startMagic: 9, players, votes: on("d"), dark: true });
    expect([five.unmasked, five.after, five.accusation, five.end]).toEqual(["d", 0, 0, "zero"]);
  });
});

describe("une partie comme la vraie, de la semaine 3 à la fin", () => {
  type Outcome = "k2" | "k3" | "innocent" | "none";
  type Week = "catch" | "wrong" | "none";

  /**
   * Joue la semaine 3 avec une issue imposée, la nuit (recrues, retours, Magie emportée), puis les
   * semaines 4 et 5 avec une issue imposée chacune, comme le serveur : des bougies brûlent, donc
   * une Magie éteinte en semaine 4 laisse la partie continuer jusqu'à la semaine 5.
   */
  function play(outcome: Outcome, weeks: [Week, Week], spared: ReadonlySet<string> = SPARED) {
    let players: (Player & { outRound: number | null })[] = realGame();
    let magic = 8;
    const startMagic = 12;
    const unmask = (target: string): Vote[] =>
      players
        .filter((p) => !p.out && p.id !== target)
        .slice(0, 3)
        .map((p) => ({ voter: p.id, target }));
    const r3 = resolveRound({
      round: 3,
      magic,
      startMagic,
      players,
      votes: outcome === "none" ? [] : unmask(outcome === "innocent" ? "p7" : outcome),
    });
    players = players.map((p) => (p.id === r3.unmasked ? { ...p, out: true, outRound: 3 } : p));
    const night = nightOfKrampus(players, r3.after, 3, spared, random);
    magic = nightMagic(r3.after, night.hidden);
    const returned = players.filter((p) => p.out && p.role === "gr").map((p) => p.id);
    players = players.map((p) =>
      night.recruits.includes(p.id)
        ? { ...p, role: "gr", since: 4 }
        : returned.includes(p.id)
          ? { ...p, role: "pn", since: 4, caught: p.outRound, out: false, outRound: null }
          : p,
    );
    const trace = [magic];
    let end: string | null = null;
    for (let round = 4; round <= ROUNDS && !end; round++) {
      const week = weeks[round - 4]!;
      const pool = players.filter((p) => !p.out && p.role === (week === "catch" ? "gr" : "pn"));
      const target = week === "none" ? null : pool[pool.length - 1]!.id;
      const dark = magic <= 0;
      const res = resolveRound({
        round,
        magic,
        startMagic,
        players,
        votes: target ? unmask(target) : [],
        dark,
      });
      expect(res.unmasked).toBe(target);
      magic = res.after;
      end = res.end === "zero" && round < ROUNDS && !dark ? null : res.end;
      players = players.map((p) => (p.id === res.unmasked ? { ...p, out: true, outRound: round } : p));
      trace.push(magic);
    }
    return { night, trace, magic, end, returned, r3 };
  }

  const OUTCOMES = ["k2", "k3", "innocent", "none"] as const;
  const WEEKS = ["catch", "wrong", "none"] as const;

  it("la Nuit : retours, épargnés, et la Magie emportée selon les Krampus cachés", () => {
    for (const outcome of OUTCOMES) {
      for (let k = 0; k < 200; k++) {
        const { night, returned, trace } = play(outcome, ["none", "none"]);
        expect(returned).toEqual(outcome === "k2" || outcome === "k3" ? ["k1", outcome] : ["k1"]);
        for (const id of returned) expect(night.recruits).not.toContain(id);
        for (const id of SPARED) expect(night.recruits).not.toContain(id);
        expect(trace[0]).toBe(2 * night.hidden - 4);
      }
    }
  });

  it("la Magie ne tient que si un Krampus est démasqué en semaine 4 puis un autre en semaine 5", () => {
    // Avec deux épargnés, ou un seul (a2, déjà démasqué : a1 peut alors être recruté).
    for (const spared of [SPARED, new Set(["a2"])])
      for (const outcome of OUTCOMES) {
        for (const w4 of WEEKS) {
          for (const w5 of WEEKS) {
            for (let k = 0; k < 50; k++) {
              const { trace, end } = play(outcome, [w4, w5], spared);
              // La partie va toujours jusqu'à la semaine 5.
              expect(trace).toHaveLength(3);
              if (w4 === "catch" && w5 === "catch") {
                expect(trace.at(-1)).toBeGreaterThan(0);
                expect(end).toBe("last-round");
              } else {
                expect(trace.at(-1)).toBe(0);
                expect(end).toBe("zero");
              }
            }
          }
        }
      }
  });

  it("chiffres attendus de la vraie partie", () => {
    // Un Krampus démasqué en semaine 3 : 9, quatre Krampus cachés, la Magie tombe à 4.
    expect(play("k2", ["none", "none"]).trace[0]).toBe(4);
    expect(play("none", ["none", "none"]).trace[0]).toBe(2);
    expect(play("innocent", ["none", "none"]).trace[0]).toBe(2);
    expect(play("k2", ["catch", "catch"]).magic).toBe(3);
    expect(play("none", ["catch", "catch"]).magic).toBe(3);
    // a1 recrutable : un Krampus démasqué en semaine 3 laisse 8 recrutables, 4 recrues.
    const open = new Set(["a2"]);
    const k2 = play("k2", ["none", "none"], open);
    expect([k2.night.hidden, k2.trace[0]]).toEqual([5, 6]);
    expect(play("k2", ["catch", "catch"], open).magic).toBe(3);
    const none = play("none", ["none", "none"], open);
    expect([none.night.hidden, none.trace[0]]).toEqual([3, 2]);
  });
});
