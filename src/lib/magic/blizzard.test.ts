import { describe, expect, it } from "vitest";
import {
  STORM_LOSS,
  blizzardUnmasks,
  playerPoints,
  resolveBlizzard,
  threshold,
  type Player,
  type Vote,
} from "./engine";
import { gazetteStory } from "./texts";
import type { Gazette } from "./types";

// Semaine 5 d'une partie à 12 : 2 Krampus cachés (k1, k2), 1 Krampus déjà démasqué (k0),
// 9 Pères Noël. Magie 4 sur 12. Seuil : 3 désignations.
const roster: Player[] = [
  { id: "k0", role: "gr", out: true },
  { id: "k1", role: "gr", out: false },
  { id: "k2", role: "gr", out: false },
  ...[1, 2, 3, 4, 5, 6, 7, 8, 9].map((i): Player => ({ id: `p${i}`, role: "pn", out: false })),
];
const v = (voter: string, target: string): Vote => ({ voter, target });
/** `n` désignations sur `target`, par des Pères Noël différents à partir de `from`. */
const on = (target: string, n: number, from: number): Vote[] =>
  Array.from({ length: n }, (_, i) => v(`p${from + i}`, target));
const storm = (votes: Vote[]) =>
  resolveBlizzard({ round: 5, magic: 4, startMagic: 12, players: roster, votes });

describe("coup de blizzard : qui est démasqué", () => {
  it("a un seuil de 3 désignations sur ce groupe", () => {
    expect(threshold(roster.length)).toBe(3);
  });

  it("démasque les deux plus désignés", () => {
    expect(blizzardUnmasks(roster, [...on("k1", 4, 1), ...on("k2", 3, 5)]).ids).toEqual(["k1", "k2"]);
  });

  it("démasque deux ex aequo en tête", () => {
    expect(blizzardUnmasks(roster, [...on("k1", 3, 1), ...on("k2", 3, 4)]).ids.sort()).toEqual(["k1", "k2"]);
  });

  it("ne démasque que le premier si la deuxième place est partagée", () => {
    const votes = [...on("k1", 4, 1), ...on("k2", 3, 5), v("k1", "p1"), v("k2", "p1"), v("p8", "p1")];
    expect(blizzardUnmasks(roster, votes).ids).toEqual(["k1"]);
  });

  it("ne démasque personne si trois sont à égalité en tête", () => {
    const votes = [...on("k1", 3, 1), ...on("k2", 3, 4), ...on("p9", 3, 1)];
    expect(blizzardUnmasks(roster, votes).ids).toEqual([]);
  });

  it("ne démasque pas le second sous le seuil", () => {
    expect(blizzardUnmasks(roster, [...on("k1", 4, 1), ...on("k2", 2, 5)]).ids).toEqual(["k1"]);
  });
});

describe("coup de blizzard : la Magie (simulation de départ, Magie 4)", () => {
  it("A. les deux Krampus démasqués : 4 + 2 + 2 = 8, Pères Noël", () => {
    const r = storm([...on("k1", 4, 1), ...on("k2", 3, 5)]);
    expect([r.after, r.storm, r.sabotage, r.end, r.winner]).toEqual([8, 0, 0, "all-caught", "pn"]);
  });

  it("B. un Krampus seul démasqué : 4 + 2 − 1 − 4 = 1, Pères Noël", () => {
    const r = storm(on("k1", 4, 1));
    expect([r.after, r.storm, r.end, r.winner]).toEqual([1, STORM_LOSS, "last-round", "pn"]);
  });

  it("C. un Krampus et un Père Noël : 4 + 2 − 1 − 1 − 4 = 0, la dette se joue aux bougies", () => {
    const r = storm([...on("k1", 4, 2), ...on("p1", 3, 6)]);
    expect([r.after, r.end]).toEqual([0, "zero"]);
  });

  it("D. un Père Noël seul : 4 − 1 − 2 − 8 = −7", () => {
    expect(storm(on("p1", 3, 2)).after).toBe(-7);
  });

  it("E. personne : 4 − 2 − 8 = −6", () => {
    const r = storm([]);
    expect([r.after, r.end, r.winner]).toEqual([-6, "zero", "gr"]);
  });

  it("F. deux Pères Noël : 4 − 1 − 1 − 2 − 8 = −8", () => {
    expect(storm([...on("p1", 3, 2), ...on("p2", 3, 5)]).after).toBe(-8);
  });
});

describe("coup de blizzard : les points", () => {
  it("compte les deux démasqués de la même semaine", () => {
    const people = [
      { id: "k1", role: "gr" as const, outRound: 5 },
      { id: "k2", role: "gr" as const, outRound: 5 },
      { id: "p1", role: "pn" as const, outRound: null },
      { id: "p2", role: "pn" as const, outRound: null },
    ];
    const points = playerPoints(people, [{ round: 5, votes: [v("p1", "k1"), v("p2", "k2")] }]);
    expect(points.get("p1")!.map((l) => l.kind)).toEqual(["flair", "catch"]);
    expect(points.get("p2")!.map((l) => l.kind)).toEqual(["flair", "catch"]);
    expect(points.get("k2")!.map((l) => l.kind)).toEqual(["caught"]);
  });
});

describe("coup de blizzard : la gazette", () => {
  const base: Gazette = {
    round: 5,
    before: 4,
    after: 0,
    accusation: 0,
    sabotage: 2,
    unmasked: null,
    missed: "none",
    votes: [],
    clue: null,
    certs: false,
    winner: null,
    end: "suspended",
    unmasked2: null,
    storm: 8,
    debt: -6,
    flames: { lit: 8, blown: 1 },
  };

  it("raconte la dette et le sursis des bougies", () => {
    const text = gazetteStory(base).paragraphs.join(" ");
    expect(text).toContain("n'ont démasqué personne");
    expect(text).toContain("éteignent 10 points de Magie");
    expect(text).toContain("une dette de 6 points");
    expect(text).toContain("le Miracle attend la révélation");
  });

  it("annonce deux démasqués", () => {
    const story = gazetteStory({
      ...base,
      unmasked: { name: "Lou", role: "gr" },
      unmasked2: { name: "Max", role: "gr" },
      accusation: 4,
      after: 8,
      storm: 0,
      sabotage: 0,
      debt: undefined,
      end: "all-caught",
      winner: "pn",
    });
    expect(story.headline).toContain("Tous les Krampus sont démasqués");
    expect(story.paragraphs.join(" ")).toContain("les deux personnes les plus désignées");
  });

  it("dit quand les bougies ne suffisent pas", () => {
    const text = gazetteStory({
      ...base,
      end: "zero",
      winner: "gr",
      flames: { lit: 4, blown: 2 },
    }).paragraphs.join(" ");
    expect(text).toContain("ne suffisent pas à rembourser la dette");
  });
});
