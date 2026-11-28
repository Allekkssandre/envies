import { describe, expect, it } from "vitest";
import { flameState, flameStats, flameTargets, miracleMagic, type Flame } from "./flame";

const flame = (holder: string, patch: Partial<Flame> = {}): Flame => ({
  holder,
  giver: null,
  litRound: null,
  blownRound: null,
  passedTo: null,
  ...patch,
});

describe("la flamme", () => {
  it("reçue, allumée ou soufflée", () => {
    expect(flameState(flame("a"))).toBe("received");
    expect(flameState(flame("a", { litRound: 4 }))).toBe("lit");
    expect(flameState(flame("a", { blownRound: 4 }))).toBe("blown");
  });

  it("se confie à quelqu'un d'autre, qui n'en a pas encore eu et peut encore agir", () => {
    const players = [
      { id: "me", role: "pn" as const, out: false },
      { id: "has", role: "pn" as const, out: false },
      { id: "free", role: "gr" as const, out: false },
      { id: "outPn", role: "pn" as const, out: true },
      { id: "outGr", role: "gr" as const, out: true },
    ];
    const flames = [flame("me", { litRound: 3 }), flame("has", { blownRound: 4 })];
    expect(flameTargets(players, flames, "me")).toEqual(["free", "outPn"]);
  });

  it("compte les bougies allumées et les flammes soufflées de la semaine", () => {
    const flames = [
      flame("a", { litRound: 3, passedTo: "b" }),
      flame("b", { litRound: 4 }),
      flame("c", { blownRound: 4 }),
      flame("d", { blownRound: 5 }),
      flame("e"),
    ];
    expect(flameStats(flames, 4)).toEqual({ lit: 2, blown: 1 });
    expect(flameStats(flames, 5)).toEqual({ lit: 2, blown: 1 });
  });

  it("le Miracle rallume un point par bougie, sans dépasser la Magie de départ", () => {
    expect(miracleMagic(3, 12)).toBe(3);
    expect(miracleMagic(20, 12)).toBe(12);
  });
});
