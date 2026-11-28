import { describe, expect, it } from "vitest";
import { buildBackstage } from "./backstage";
import type { Flame } from "./flame";

const names = new Map([
  ["a", "Anne"],
  ["b", "Bruno"],
  ["c", "Chloé"],
  ["d", "David"],
  ["k", "Kim"],
  ["r", "Rémi"],
  ["e", "Ève"],
]);
const players = [
  { id: "a", role: "pn" as const },
  { id: "b", role: "pn" as const },
  { id: "c", role: "pn" as const },
  { id: "d", role: "pn" as const },
  { id: "k", role: "gr" as const },
  { id: "r", role: "gr" as const, since: 4 },
  { id: "e", role: "pn" as const, since: 4 },
];
const flame = (holder: string, patch: Partial<Flame> = {}): Flame => ({
  holder,
  giver: null,
  litRound: null,
  blownRound: null,
  passedTo: null,
  ...patch,
});

describe("les coulisses", () => {
  it("distinguent les Krampus de départ et les recrues de la Nuit", () => {
    const b = buildBackstage({ players, names, flames: [], atouts: [] });
    expect(b.krampus).toEqual(["Kim", "Ève"]);
    expect(b.recruits).toEqual(["Rémi"]);
    expect(b.returned).toEqual(["Ève"]);
  });

  it("suivent chaque flamme de main en main depuis les lutins, sans nommer les premiers porteurs", () => {
    const flames = [
      flame("a", { litRound: 3, passedTo: "r" }),
      flame("r", { giver: "a", blownRound: 4 }),
      flame("d", { litRound: 3, passedTo: "b" }),
      flame("b", { giver: "d", litRound: 4, passedTo: "c" }),
      flame("c", { giver: "b" }),
      // Une première flamme jamais confiée : rien à raconter.
      flame("k", { litRound: 3 }),
    ];
    const b = buildBackstage({ players, names, flames, atouts: [] });
    expect(b.flamePaths).toEqual([
      [
        { name: "Les lutins", state: null },
        { name: "Rémi", state: "blown" },
      ],
      [
        { name: "Les lutins", state: null },
        { name: "Bruno", state: "lit" },
        { name: "Chloé", state: "received" },
      ],
    ]);
  });

  it("racontent les pouvoirs, et l'Alibi qui a trompé une Loupe", () => {
    const b = buildBackstage({
      players,
      names,
      flames: [],
      atouts: [
        { participantId: "a", round: 2, kind: "loupe", targets: ["k", "b"], found: false },
        { participantId: "k", round: 1, kind: "alibi" },
        { participantId: "b", round: 4, kind: "loupe", targets: ["r", "c"], found: true },
        { participantId: "c", round: 3, kind: "loupe", targets: ["r", "d"], found: false },
      ],
    });
    expect(b.atouts.map((a) => a.round)).toEqual([1, 2, 3, 4]);
    expect(b.atouts[0]!.text).toContain("Kim a joué l'Alibi : à l'abri des Loupes les semaines 1 et 2");
    expect(b.atouts[1]!.text).toContain("rien de suspect, grâce à l'Alibi de Kim");
    // Semaine 3, Rémi était encore Père Noël : la Loupe disait vrai.
    expect(b.atouts[2]!.text).toContain("rien de suspect, et pour cause");
    expect(b.atouts[3]!.text).toContain("un Krampus se cachait parmi eux");
  });
});
