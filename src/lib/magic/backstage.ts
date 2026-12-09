import { alibiWeeks, roleAt, type AtoutKind, type Clue, type Role } from "./engine";
import { flameState, type Flame, type FlameState } from "./flame";

/** Étape d'une flamme dans les coulisses : son état, ou soufflée par le blizzard. */
export type PathState = FlameState | "snuffed";
import { clueText } from "./texts";

// Les coulisses, montrées à la révélation : ce que chacun a fait dans l'ombre.

export type Backstage = {
  /** Krampus tirés au sort au début de la partie. */
  krampus: string[];
  /** Pères Noël recrutés pendant la Nuit des Krampus. */
  recruits: string[];
  /** Krampus démasqués revenus en Pères Noël pendant la Nuit des Krampus. */
  returned: string[];
  /**
   * Chemins de la flamme, chacun depuis une première flamme. Les premiers porteurs restent
   * discrets : le chemin commence par « Les lutins » (`state` nul), puis la première personne à
   * qui ils l'ont confiée.
   */
  flamePaths: { name: string; state: PathState | null }[][];
  /** Pouvoirs joués, semaine par semaine. */
  atouts: { round: number; text: string }[];
};

type BackstagePlayer = { id: string; role: Role; since?: number | null };
type BackstageAtout = {
  participantId: string;
  round: number;
  kind: AtoutKind;
  targets?: [string, string];
  found?: boolean;
  clue?: Clue;
};

export function buildBackstage(input: {
  players: readonly BackstagePlayer[];
  names: ReadonlyMap<string, string>;
  flames: readonly Flame[];
  atouts: readonly BackstageAtout[];
}): Backstage {
  const { players, names, flames, atouts } = input;
  const name = (id: string) => names.get(id) ?? "Quelqu'un";
  const byId = new Map(players.map((p) => [p.id, p]));

  // Krampus de départ : ceux qui le sont restés, et ceux qui sont revenus en Pères Noël.
  const krampus = players.filter((p) => (p.role === "gr") === !p.since).map((p) => name(p.id));
  const recruits = players.filter((p) => p.role === "gr" && p.since).map((p) => name(p.id));
  const returned = players.filter((p) => p.role === "pn" && p.since).map((p) => name(p.id));

  const byHolder = new Map(flames.map((f) => [f.holder, f]));
  const flamePaths = flames
    .filter((f) => f.giver === null && f.passedTo)
    .map((root) => {
      const path: { name: string; state: PathState | null }[] = [{ name: "Les lutins", state: null }];
      const seen = new Set<string>([root.holder]);
      let f: Flame | undefined = byHolder.get(root.passedTo!);
      while (f && !seen.has(f.holder)) {
        seen.add(f.holder);
        path.push({ name: name(f.holder), state: f.snuffed ? "snuffed" : flameState(f) });
        f = f.passedTo ? byHolder.get(f.passedTo) : undefined;
      }
      return path;
    })
    .filter((path) => path.length > 1);

  const lines = [...atouts]
    .sort((a, b) => a.round - b.round)
    .map((a) => {
      const who = name(a.participantId);
      if (a.kind === "loupe" && a.targets) {
        const [x, y] = a.targets;
        if (a.found) {
          return {
            round: a.round,
            text: `Semaine ${a.round}, ${who} a examiné ${name(x)} et ${name(y)} à la Loupe : un Krampus se cachait parmi eux.`,
          };
        }
        // Rien trouvé alors qu'un Krampus était là : son Alibi l'a couvert.
        const covered = a.targets.filter((id) => {
          const p = byId.get(id);
          return p && roleAt(p, a.round) === "gr";
        });
        return {
          round: a.round,
          text: covered.length
            ? `Semaine ${a.round}, ${who} a examiné ${name(x)} et ${name(y)} à la Loupe : rien de suspect, grâce à l'Alibi de ${covered.map(name).join(" et ")}.`
            : `Semaine ${a.round}, ${who} a examiné ${name(x)} et ${name(y)} à la Loupe : rien de suspect, et pour cause.`,
        };
      }
      if (a.kind === "fausse_piste" && a.clue) {
        return {
          round: a.round,
          text: `Semaine ${a.round}, ${who} a glissé une fausse piste dans la gazette : « ${clueText(a.clue)} »`,
        };
      }
      const weeks = alibiWeeks(a.round);
      return {
        round: a.round,
        text:
          weeks.length > 1
            ? `Semaine ${a.round}, ${who} a joué l'Alibi : à l'abri des Loupes les semaines ${weeks[0]} et ${weeks[weeks.length - 1]}.`
            : `Semaine ${a.round}, ${who} a joué l'Alibi : à l'abri des Loupes la semaine ${a.round}.`,
      };
    });

  return { krampus, recruits, returned, flamePaths, atouts: lines };
}

export const FLAME_STATE_LABEL: Record<PathState, string> = {
  snuffed: "bougie soufflée par le blizzard",
  lit: "bougie allumée",
  blown: "flamme soufflée",
  received: "jamais allumée",
};
