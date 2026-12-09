import { describe, expect, it } from "vitest";
import type { Rng } from "./engine";
import {
  TRIAL_LENGTH,
  TRIAL_PADS,
  blowClue,
  decodeSequence,
  encodeSequence,
  trialPassed,
  trialSequence,
} from "./trial";

function seeded(seed: number): Rng {
  let s = seed >>> 0;
  return (max) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 2 ** 32) * max);
  };
}

describe("épreuve des flocons", () => {
  it("tire une suite complète de flocons valables", () => {
    const seq = trialSequence(seeded(1));
    expect(seq).toHaveLength(TRIAL_LENGTH);
    expect(seq.every((n) => n >= 0 && n < TRIAL_PADS)).toBe(true);
    expect(decodeSequence(encodeSequence(seq))).toEqual(seq);
  });

  it("ne réussit que sur la suite entière, sans erreur", () => {
    const seq = [0, 1, 2, 3, 0, 1, 2, 3, 3, 2, 1, 0, 2, 3];
    expect(seq).toHaveLength(TRIAL_LENGTH);
    expect(trialPassed(seq, seq)).toBe(true);
    expect(trialPassed(seq, seq.slice(0, 13))).toBe(false);
    expect(trialPassed(seq, [...seq.slice(0, 13), 1])).toBe(false);
    expect(trialPassed(seq, [...seq, 0])).toBe(false);
    expect(trialPassed([0, 1], [0, 1])).toBe(false);
  });
});

describe("indice sur une flamme soufflée", () => {
  const blows = [
    { holder: "k1", receivedAt: "2026-12-02T21:14:00Z" },
    { holder: "k2", receivedAt: "2026-12-04T08:30:00Z" },
  ];
  const candidates = ["k1", "k2", "p1", "p2", "p3"];

  it("donne toujours le vrai souffleur et un autre nom", () => {
    for (let seed = 0; seed < 200; seed++) {
      const clue = blowClue(blows, candidates, "p1", seeded(seed))!;
      const blow = blows.find((b) => clue.names.includes(b.holder) && b.receivedAt === clue.at)!;
      expect(blow).toBeDefined();
      const other = clue.names.find((n) => n !== blow.holder)!;
      expect(other).not.toBe("p1");
      expect(other).not.toBe(blow.holder);
    }
  });

  it("place le vrai nom tantôt en premier, tantôt en second", () => {
    const firsts = new Set<boolean>();
    for (let seed = 0; seed < 50; seed++) {
      const clue = blowClue(blows.slice(0, 1), candidates, "p1", seeded(seed))!;
      firsts.add(clue.names[0] === "k1");
    }
    expect(firsts).toEqual(new Set([true, false]));
  });

  it("ne donne rien sans flamme soufflée", () => {
    expect(blowClue([], candidates, "p1", seeded(3))).toBeNull();
  });
});

describe("hasard de la suite", () => {
  it("donne des suites différentes et utilise les quatre flocons", () => {
    let s = 7;
    const rng = (max: number) => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return Math.floor((s / 2 ** 32) * max);
    };
    const seqs = Array.from({ length: 50 }, () => encodeSequence(trialSequence(rng)));
    expect(new Set(seqs).size).toBe(50);
    expect(new Set(seqs.join(""))).toEqual(new Set(["0", "1", "2", "3"]));
  });
});
