import { describe, expect, it } from "vitest";
import { loupeVoteTargets } from "./loupeVote";

const b = (voter: string, a: string, c: string) => ({ voter, targets: [a, c] });

describe("loupeVoteTargets", () => {
  it("garde les deux plus désignés", () => {
    const r = loupeVoteTargets([b("1", "A", "B"), b("2", "A", "B"), b("3", "A", "C")]);
    expect(r.targets).toEqual(["A", "B"]);
    expect(r.counts).toEqual({ A: 3, B: 2, C: 1 });
  });

  it("garde les ex aequo du deuxième rang", () => {
    const r = loupeVoteTargets([b("1", "A", "B"), b("2", "A", "C"), b("3", "A", "D")]);
    expect(r.targets).toEqual(["A", "B", "C", "D"]);
  });

  it("garde les ex aequo du premier rang", () => {
    const r = loupeVoteTargets([b("1", "A", "B"), b("2", "C", "D"), b("3", "A", "C")]);
    expect(r.targets).toEqual(["A", "C"]);
  });

  it("un seul joueur désigné", () => {
    expect(loupeVoteTargets([{ voter: "1", targets: ["A", "A"] }]).targets).toEqual(["A"]);
  });

  it("aucun vote", () => {
    expect(loupeVoteTargets([]).targets).toEqual([]);
  });
});
