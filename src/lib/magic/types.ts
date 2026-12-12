import type { Backstage } from "./backstage";
import type { AtoutKind, Clue, PointKind, Role, RoundResult } from "./engine";

// Ce que le navigateur reçoit du jeu. Le rôle des autres n'y figure qu'une fois démasqués,
// ou à la révélation finale.

/** Gazette d'une semaine. La semaine 0 annonce l'ouverture et le premier indice. */
export type Gazette = {
  round: number;
  before: number;
  after: number;
  accusation: number;
  sabotage: number;
  unmasked: { name: string; role: Role } | null;
  /** Personne démasquée faute de seuil ou à cause d'une égalité. */
  missed: "tie" | "threshold" | "none" | null;
  /** Désignations de la semaine, publiées après coup. */
  votes: { voter: string; target: string }[];
  /** Indice pour la semaine suivante. */
  clue: Clue | null;
  /** Les secrets personnels viennent d'être distribués. */
  certs: boolean;
  /** La Nuit des Krampus : recrues de la nuit, Krampus cachés après elle, Magie projetée. */
  /** `returned` : Krampus démasqués revenus en jeu, Pères Noël, cette nuit-là. */
  /** `drain` : Magie emportée par les Krampus cette nuit-là, déjà retirée de `after`. */
  night?: { recruits: number; hidden: number; projection: number; returned?: string[]; drain?: number };
  /** La Magie vient de s'éteindre, mais des bougies brûlent : la partie continue. */
  held?: boolean;
  /** Semaine jouée Magie éteinte : les démasquages ne comptent plus que pour les points. */
  dark?: boolean;
  /** Bougies allumées en tout, flammes soufflées cette semaine (après la Nuit des Krampus). */
  flames?: { lit: number; blown: number };
  /**
   * Manche de sanction du Haut Conseil des Pères Noël : les désignations des Krampus sont
   * publiées mais n'ont pas compté, et la Magie n'a pas pu baisser.
   */
  sanction?: boolean;
  /** Coup de blizzard : second démasqué de la semaine. */
  unmasked2?: { name: string; role: Role } | null;
  /** Coup de blizzard : perte en plus du sabotage, pour les Krampus encore cachés. */
  storm?: number;
  /** Magie passée sous zéro (négatif) : la dette que les bougies doivent rembourser. */
  debt?: number;
  winner: Role | null;
  /**
   * `suspended` : la Magie s'est éteinte alors que des bougies brûlaient, la victoire attend la
   * révélation. `miracle` : la gazette de la révélation, où les bougies rallument la Magie.
   */
  end: RoundResult["end"] | "suspended" | "miracle";
};

/** La flamme, vue par le joueur. */
export type FlameView = {
  state: "none" | "received" | "lit" | "blown" | "snuffed";
  /** À qui le joueur a confié sa flamme. */
  passedTo: string | null;
  /** Krampus caché : peut souffler une flamme reçue. */
  canBlow: boolean;
  /** Le joueur peut encore agir (partie en cours). */
  open: boolean;
  /** À qui la flamme peut être confiée. */
  targets: { id: string; name: string }[];
};

/** L'épreuve des flocons, pendant un coup de blizzard, vue par le joueur. */
export type TrialView = {
  /** `started` : commencée puis interrompue (perdue). */
  state: "ready" | "started" | "won" | "lost" | "closed";
  /** Père Noël qui a réussi : deux noms, dont celui qui a soufflé une flamme confiée à `at`. */
  clue?: { names: [string, string]; at: string } | null;
  /** Krampus qui a réussi : tous les Krampus cachés ont-ils réussi (deux bougies soufflées) ? */
  pact?: "waiting" | "done";
  /** Récompense spéciale : une Loupe, à jouer ou déjà jouée. */
  loupe?: {
    done: { names: [string, string]; found: boolean } | null;
    open: boolean;
    targets: { id: string; name: string }[];
  };
  /** Fin de l'épreuve (ISO) ; nulle : jusqu'à la clôture de la semaine. */
  until: string | null;
  /** Bougies soufflées par le blizzard, pour tous. */
  snuffed: number;
};

export type MagicPlayer = {
  id: string;
  name: string;
  me: boolean;
  /** Rôle révélé par un démasquage. */
  out: Role | null;
  outRound: number | null;
};

export type RevealRow = {
  /** Identifiant du joueur : retrouve ses lignes de points après la révélation. */
  id?: string;
  name: string;
  role: Role;
  outRound: number | null;
  flair: number;
  /** Points personnels ; absents des parties révélées avant leur création. */
  points?: number;
  /** Nombre de fois où chaque ligne du barème a joué. */
  detail?: Partial<Record<PointKind, number>>;
  /** Lignes de points figées à la révélation (corrections et bonus compris). */
  lines?: PointLineView[];
};

/** Une ligne de points, vue par le joueur concerné. */
export type PointLineView = { kind: PointKind; round: number; points: number; target: string | null };

export type NoteMark = "suspect" | "innocent";

/** L'atout du joueur, vu par lui seul. */
export type PlayedAtout = {
  kind: AtoutKind;
  round: number;
  loupe?: { names: [string, string]; found: boolean };
  clue?: Clue;
};

/**
 * Un pouvoir par rôle : après un changement de camp à la Nuit des Krampus, le pouvoir du nouveau
 * rôle s'ajoute ; `before` garde celui joué avec l'ancien rôle, pour mémoire.
 */
export type AtoutView = { before?: PlayedAtout } & (
  | { state: "locked" }
  | {
      state: "ready";
      /** Krampus : faux indices proposés pour la gazette de cette semaine ; vide si impossible. */
      options: Clue[];
      /** Krampus : un autre Krampus a déjà préparé une fausse piste cette semaine. */
      fakeTaken: boolean;
    }
  | ({ state: "used" } & PlayedAtout)
);

export type MagicStatus = "waiting" | "playing" | "over" | "revealed";

export type MagicView = {
  title: string;
  status: MagicStatus;
  startsAt: string;
  roundDays: number;
  startMagic: number;
  magic: number;
  /** Semaine en cours (1 à 5), ou `null` hors partie. */
  round: number | null;
  /** Fin de la semaine en cours. */
  deadline: string | null;
  winner: Role | null;
  threshold: number;
  me: {
    role: Role;
    out: boolean;
    /** Recruté par les Krampus pendant la Nuit des Krampus. */
    recruited: boolean;
    /** Krampus démasqué revenu en jeu, Père Noël, à la Nuit des Krampus. */
    returned: boolean;
    /** Secret personnel : un joueur qui n'est pas un Krampus. */
    cert: string | null;
    /** Krampus seulement : les autres Krampus. */
    accomplices: { name: string; out: boolean }[];
  };
  players: MagicPlayer[];
  vote: { mine: string | null; voters: number; open: boolean };
  atout: AtoutView;
  /** Carnet d'enquête : notes du joueur, par identifiant. */
  notes: Record<string, NoteMark>;
  /** La flamme, après la Nuit des Krampus ; `null` avant. */
  flame: FlameView | null;
  trial: TrialView | null;
  /** Loupe collective, après le bilan de l'épreuve ; `null` sans Loupe à voter. */
  loupeVote: LoupeVoteView | null;
  /** Main tendue, seulement pour le joueur visé ; `null` sinon. */
  redemption: RedemptionView | null;
  gazettes: Gazette[];
  /**
   * Points personnels connus du joueur. Pour un Père Noël, le flair sur un joueur dont le rôle
   * n'est pas encore révélé reste caché jusqu'à la révélation : il trahirait ce rôle.
   */
  points: { total: number; lines: PointLineView[]; pending: boolean };
  reveal: RevealRow[] | null;
  /** Les coulisses de la partie, à la révélation seulement. */
  backstage: Backstage | null;
};

/** Résumé pour l'organisation : rien sur les rôles. */
export type MagicSummary = {
  status: MagicStatus;
  startsAt: string;
  roundDays: number;
  startMagic: number;
  magic: number;
  round: number;
  winner: Role | null;
  players: number;
};

/** Ce que la page du tirage montre du jeu, pour y entrer d'un clic. Rien sur les rôles. */
export type MagicTeaser = {
  status: MagicStatus;
  /** Semaine en cours, ou `null` hors partie. */
  round: number | null;
  magic: number;
  startMagic: number;
  startsAt: string;
  deadline: string | null;
  /** Le joueur a désigné un suspect cette semaine. */
  voted: boolean;
  /** Le joueur peut encore désigner (un Krampus démasqué ne le peut plus). */
  canVote: boolean;
};

/** Loupe collective : une Loupe pas jouée à temps, votée par tous les joueurs. */
export type LoupeVoteView = {
  /** Nombre de Loupes confiées au vote. */
  count: number;
  /** Le joueur peut voter (pas un Krampus démasqué). */
  canVote: boolean;
  /** Vote ouvert pour ce joueur : pas encore voté, avant la clôture. */
  open: boolean;
  /** Les deux joueurs désignés par ce joueur. */
  mine: [string, string] | null;
  votes: number;
  total: number;
  until: string | null;
  targets: { id: string; name: string }[];
  /** Après la clôture : joueurs examinés et ce que la Loupe a vu ; `null` avant. */
  result: { names: string[]; found: boolean } | null;
  closed: boolean;
};

/** Main tendue : une offre faite à un seul joueur, oui ou non, une fois. Textes réglés en base. */
export type RedemptionView = {
  state: "offer" | "yes" | "no" | "silence";
  until: string;
  question: string;
  yes: string;
  no: string;
  /** Après la réponse : ce que dit la page. */
  outcome: string | null;
};
