import { describe, expect, it } from "vitest";
import { CATCH_GAIN, playerPoints, resolveRound, threshold, type Player, type Vote } from "./engine";
import { SANCTION_HEADLINE, SANCTION_TEXT, gazetteStory } from "./texts";
import type { Gazette } from "./types";

// Manche de sanction (docs/14-magie-de-noel.md § Manche de sanction) : les désignations des
// Krampus ne comptent pas pour démasquer, et la Magie ne peut que monter.

// 8 joueurs : k1 et k2 Krampus cachés, p1 à p6 Pères Noël. Seuil : 2 désignations.
const roster: Player[] = [
  { id: "k1", role: "gr", out: false },
  { id: "k2", role: "gr", out: false },
  ...[1, 2, 3, 4, 5, 6].map((i): Player => ({ id: `p${i}`, role: "pn", out: false })),
];
const v = (voter: string, target: string): Vote => ({ voter, target });
const round = (votes: Vote[], sanction: boolean, magic = 6) =>
  resolveRound({ round: 4, magic, startMagic: 12, players: roster, votes, sanction });

describe("manche de sanction", () => {
  it("garde un seuil de deux désignations sur ce groupe", () => {
    expect(threshold(roster.length)).toBe(2);
  });

  it("ne compte pas les désignations des Krampus pour démasquer", () => {
    // Avec les Krampus, p1 mène (3) ; sans eux, k1 mène (2).
    const votes = [v("k1", "p1"), v("k2", "p1"), v("p2", "p1"), v("p3", "k1"), v("p4", "k1")];
    expect(round(votes, false).unmasked).toBe("p1");
    const r = round(votes, true);
    expect(r.unmasked).toBe("k1");
    expect(r.counts).toEqual({ p1: 1, k1: 2 });
    expect(r.top).toBe(2);
    expect(r.leaders).toEqual(["k1"]);
  });

  it("donne l'égalité sur les seules désignations qui comptent", () => {
    const r = round([v("p2", "p1"), v("p3", "k1"), v("k1", "p3")], true);
    expect(r.unmasked).toBeNull();
    expect(r.top).toBe(1);
    expect(r.leaders.sort()).toEqual(["k1", "p1"]);
  });

  it("empêche les Krampus cachés de faire baisser la Magie", () => {
    expect(round([], false).after).toBe(4);
    const r = round([], true);
    expect(r.sabotage).toBe(0);
    expect(r.after).toBe(6);
  });

  it("garde la perte d'une erreur sur la personne, sans sabotage", () => {
    const votes = [v("p2", "p1"), v("p3", "p1")];
    const normal = round(votes, false);
    expect(normal.unmaskedRole).toBe("pn");
    expect(normal.after).toBe(6 - 1 - 2);
    const r = round(votes, true);
    expect(r.unmasked).toBe("p1");
    expect(r.accusation).toBe(-1);
    expect(r.sabotage).toBe(0);
    expect(r.after).toBe(6 - 1);
  });

  it("garde le gain d'un Krampus démasqué, sans dépasser la Magie de départ", () => {
    const votes = [v("p2", "k1"), v("p3", "k1")];
    expect(round(votes, true).after).toBe(6 + CATCH_GAIN);
    expect(round(votes, true, 11).after).toBe(12);
  });

  it("finit la partie si le dernier Krampus caché est démasqué", () => {
    const last: Player[] = roster.map((p): Player => (p.id === "k2" ? { ...p, out: true } : p));
    const r = resolveRound({
      round: 4,
      magic: 2,
      startMagic: 12,
      players: last,
      votes: [v("p2", "k1"), v("p3", "k1")],
      sanction: true,
    });
    expect(r.end).toBe("all-caught");
    expect(r.winner).toBe("pn");
  });

  it("compte une recrue de la Nuit comme Krampus pendant la semaine de sanction", () => {
    const recruit: Player[] = roster.map((p): Player => (p.id === "p6" ? { ...p, role: "gr", since: 4 } : p));
    const r = resolveRound({
      round: 4,
      magic: 6,
      startMagic: 12,
      players: recruit,
      votes: [v("p6", "p1"), v("p5", "p1")],
      sanction: true,
    });
    expect(r.counts).toEqual({ p1: 1 });
    expect(r.unmasked).toBeNull();
  });
});

describe("points d'une manche de sanction", () => {
  const people = [
    { id: "k1", role: "gr" as const, outRound: null },
    { id: "p1", role: "pn" as const, outRound: 4 },
    { id: "p2", role: "pn" as const, outRound: null },
  ];
  const history = [{ round: 4, votes: [v("k1", "p1"), v("p2", "p1")] }];
  const kinds = (sanctioned: number[], id: string) =>
    (playerPoints(people, history, sanctioned).get(id) ?? []).map((l) => l.kind);

  it("ne donne pas de manigance à un Krampus dont la désignation n'a pas compté", () => {
    expect(kinds([], "k1")).toEqual(["scheme", "camouflage"]);
    expect(kinds([4], "k1")).toEqual(["camouflage"]);
  });

  it("laisse les points des Pères Noël inchangés", () => {
    expect(kinds([4], "p2")).toEqual(kinds([], "p2"));
  });
});

describe("gazette d'une manche de sanction", () => {
  const base: Gazette = {
    round: 4,
    before: 2,
    after: 2,
    accusation: 0,
    sabotage: 0,
    unmasked: null,
    missed: "none",
    votes: [],
    clue: null,
    certs: false,
    winner: null,
    end: null,
    sanction: true,
  };

  it("annonce la décision du Haut Conseil en tête", () => {
    const story = gazetteStory(base);
    expect(story.headline).toBe(SANCTION_HEADLINE);
    expect(story.paragraphs.slice(0, 2)).toEqual(SANCTION_TEXT);
    expect(story.paragraphs.join(" ")).toContain("Haut Conseil des Pères Noël");
  });

  it("annonce le coût d'une erreur sur la personne", () => {
    const story = gazetteStory({
      ...base,
      unmasked: { name: "Lou", role: "pn" },
      accusation: -1,
      after: 1,
      missed: null,
    });
    expect(story.paragraphs.join(" ")).toContain("Cette erreur coûte de la Magie (−1)");
  });

  it("garde le titre de fin de partie si la partie s'arrête", () => {
    const story = gazetteStory({
      ...base,
      unmasked: { name: "Lou", role: "gr" },
      accusation: 2,
      after: 4,
      end: "all-caught",
      winner: "pn",
      missed: null,
    });
    expect(story.headline).toContain("Tous les Krampus sont démasqués");
  });

  it("ne change rien hors sanction", () => {
    const story = gazetteStory({ ...base, sanction: undefined });
    expect(story.headline).toBe("Une semaine bien calme");
    expect(story.paragraphs.join(" ")).not.toContain("Haut Conseil");
  });
});
