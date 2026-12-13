import "server-only";
import { createHash, randomInt } from "node:crypto";
import { after } from "next/server";
import {
  ATOUTS,
  CERT_ROUND,
  NIGHT_ROUND,
  nightMagic,
  nightOfKrampus,
  inGameAt,
  roleAt,
  shuffle,
  MAX_PLAYERS,
  MIN_PLAYERS,
  assignRoles,
  canBeTargeted,
  canVote,
  certificates,
  displayNames,
  fakeClueOptions,
  flair,
  loupeResult,
  makeClue,
  playerPoints,
  pointTotal,
  resolveBlizzard,
  resolveRound,
  type BlizzardResult,
  type RoundResult,
  startMagic,
  threshold,
  validVotes,
  ROUNDS,
  SABOTAGE,
  alibiWeeks,
  type AtoutKind,
  type Clue,
  type Level,
  type Person,
  type PointKind,
  type Player,
  type Role,
  type Vote,
} from "@/lib/magic/engine";
import type {
  AtoutView,
  Gazette,
  MagicSummary,
  MagicTeaser,
  MagicView,
  NoteMark,
  RevealRow,
  LoupeVoteView,
  RedemptionView,
  TrialView,
} from "@/lib/magic/types";
import { siteUrl } from "@/lib/siteUrl";
import { getFreshServiceDb as getServiceDb, type Db } from "@/server/db/client";
import {
  decryptSecret,
  decryptToken,
  encryptSecret,
  encryptToken,
  hashToken,
  newToken,
} from "@/server/santa/crypto";
import { sendMail } from "@/server/santa/mail";
import type { Json, Tables } from "@/types/database";
import {
  FIRST_FLAMES,
  flameState,
  flameStats,
  flameTargets,
  miracleMagic,
  type Flame,
} from "@/lib/magic/flame";
import { buildBackstage } from "@/lib/magic/backstage";
import { loupeVoteTargets } from "@/lib/magic/loupeVote";
import {
  blizzardMail,
  flameMail,
  trialReminderMail,
  trialReportMail,
  loupeResultMail,
  storyMail,
  gazetteMail,
  openingMail,
  reminderMail,
  lastFlameMail,
  revealFilmMail,
  revealMail,
} from "./mail";
import { hasRevealFilm } from "./film";
import {
  blowClue,
  decodeSequence,
  encodeSequence,
  trialPassed,
  trialSequence,
  type BlowClue,
} from "@/lib/magic/trial";
import { formatMoment } from "@/lib/magic/texts";

// La Magie de Noël côté serveur (docs/14-magie-de-noel.md).
// L'état avance « à la demande » : chaque lecture résout d'abord ce qui est échu (début de la
// partie, fin d'une semaine), et le cron quotidien fait de même pour que les mails partent
// même si personne ne passe. Chaque changement est écrit d'un bloc par `magic_commit`, qui
// refuse si un autre appel a écrit entre-temps ; on relit alors et on recommence.

type Game = Tables<"magic_games">;
const DAY = 24 * 60 * 60 * 1000;

const scope = (santaId: string, participantId: string) => `${santaId}:${participantId}:magic`;

/**
 * `since` : semaine depuis laquelle le joueur a changé de camp à la Nuit des Krampus (recrue,
 * ou Krampus démasqué revenu en Père Noël). `caught` : semaine où ce dernier avait été démasqué ;
 * `out_round` en base garde cette semaine, pour l'historique.
 */
type Secret = { role: Role; cert?: string; since?: number; caught?: number };

function parseSecret(value: unknown): Secret | null {
  if (typeof value !== "object" || value === null) return null;
  const { role, cert, since, caught } = value as Record<string, unknown>;
  if (role !== "pn" && role !== "gr") return null;
  return {
    role,
    ...(typeof cert === "string" ? { cert } : {}),
    ...(typeof since === "number" ? { since } : {}),
    ...(typeof caught === "number" ? { caught } : {}),
  };
}

/**
 * Jamais recrutés pendant la Nuit des Krampus (choix de l'organisation pour cette partie).
 * Identifiants de participants : sans effet sur les autres parties.
 */
const NIGHT_SPARED: ReadonlySet<string> = new Set(["07a0bb3b-c644-46b3-9ba1-41682ea5db00"]);

/**
 * Reçoivent les premières flammes à la Nuit, s'ils sont toujours Pères Noël après elle (choix de
 * l'organisation pour cette partie). Les épargnés en font partie : le Miracle reste assuré.
 */
const FIRST_FLAME_HOLDERS: ReadonlySet<string> = new Set([
  ...NIGHT_SPARED,
  "282c430d-4d1f-4c88-a771-21197db14969",
]);

export type Entry = Person &
  Player & {
    email: string;
    tokenEnc: string | null;
    cert: string | null;
    outRound: number | null;
    /** Rôle au démasquage (historique), même si le joueur a changé de camp depuis. */
    outRole: Role | null;
    since: number | null;
    caught: number | null;
  };

async function loadRoster(db: Db, santaId: string): Promise<Entry[]> {
  const [{ data: players }, { data: people }] = await Promise.all([
    db.from("magic_players").select("participant_id, secret, out_round, out_role").eq("santa_id", santaId),
    db
      .from("santa_participants")
      .select("id, first_name, last_name, email, token_enc")
      .eq("santa_id", santaId)
      .order("position"),
  ]);
  const rows = new Map((players ?? []).map((p) => [p.participant_id, p]));
  return (people ?? []).flatMap((p) => {
    const row = rows.get(p.id);
    const secret = row ? parseSecret(decryptSecret(scope(santaId, p.id), row.secret)) : null;
    if (!row || !secret) return [];
    // Krampus revenu en jeu : son ancien démasquage n'est plus qu'un souvenir (`caught`).
    const outRound = row.out_round !== null && row.out_round !== secret.caught ? row.out_round : null;
    return [
      {
        id: p.id,
        firstName: p.first_name,
        lastName: p.last_name,
        email: p.email,
        tokenEnc: p.token_enc,
        role: secret.role,
        cert: secret.cert ?? null,
        out: outRound !== null,
        outRound,
        outRole: outRound !== null && (row.out_role === "pn" || row.out_role === "gr") ? row.out_role : null,
        since: secret.since ?? null,
        caught: secret.caught ?? null,
      },
    ];
  });
}

type Commit = {
  game?: Record<string, Json>;
  players?: { id: string; secret?: string; out_round?: number; out_role?: Role }[];
  round?: { round: number; data: Json };
};

async function commit(db: Db, game: Game, c: Commit): Promise<boolean> {
  const { data, error } = await db.rpc("magic_commit", {
    p_santa: game.santa_id,
    p_version: game.version,
    p_game: c.game ?? {},
    p_players: (c.players ?? []) as unknown as Json,
    p_round: (c.round ?? null) as unknown as Json,
  });
  if (error) throw new Error(`magic_commit : ${error.message}`);
  return data === true;
}

async function loadGame(db: Db, santaId: string): Promise<Game | null> {
  const { data } = await db.from("magic_games").select("*").eq("santa_id", santaId).maybeSingle();
  return data;
}

/** Manches de sanction de la partie (au plus une), pour le calcul des points. */
const sanctionedRounds = (game: Pick<Game, "sanction_round">): number[] =>
  game.sanction_round ? [game.sanction_round] : [];

/** Désignations des semaines déjà résolues, semaine par semaine. */
async function resolvedRounds(db: Db, game: Game): Promise<{ round: number; votes: Vote[] }[]> {
  if (game.round < 1) return [];
  const { data } = await db
    .from("magic_votes")
    .select("round, voter, target")
    .eq("santa_id", game.santa_id)
    .lte("round", game.round);
  return Array.from({ length: game.round }, (_, i) => i + 1).map((round) => ({
    round,
    votes: (data ?? []).filter((v) => v.round === round),
  }));
}

const roundEnd = (game: Pick<Game, "starts_at" | "round_days">, round: number) =>
  new Date(game.starts_at).getTime() + round * game.round_days * DAY;

// ---------------------------------------------------------------------------
// Atouts
// ---------------------------------------------------------------------------

const atoutScope = (santaId: string, participantId: string) => `${santaId}:${participantId}:atout`;

type Atout = {
  participantId: string;
  round: number;
  kind: AtoutKind;
  targets?: [string, string];
  found?: boolean;
  clue?: Clue;
};

/** Pouvoir joué avec le rôle actuel (et non avant un changement de camp à la Nuit des Krampus). */
const currentRole = (me: { since: number | null }, round: number) => !me.since || round >= me.since;

async function loadAtouts(db: Db, santaId: string): Promise<Atout[]> {
  const { data } = await db
    .from("magic_atouts")
    .select("participant_id, round, secret")
    .eq("santa_id", santaId)
    .order("created_at");
  return (data ?? []).flatMap((row) => {
    const value = decryptSecret(atoutScope(santaId, row.participant_id), row.secret);
    if (typeof value !== "object" || value === null) return [];
    const v = value as Omit<Atout, "participantId" | "round">;
    if (v.kind !== "loupe" && v.kind !== "fausse_piste" && v.kind !== "alibi") return [];
    return [{ ...v, participantId: row.participant_id, round: row.round }];
  });
}

/** Tirage reproductible : les faux indices proposés restent les mêmes d'un affichage à l'autre. */
function seededRng(seed: string) {
  let s = createHash("sha256").update(seed).digest().readUInt32LE(0);
  return (max: number) => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return Math.floor((s / 2 ** 32) * max);
  };
}

const fakeOptions = (santaId: string, me: string, round: number, roster: Entry[]) =>
  round < ROUNDS ? fakeClueOptions(round + 1, roster, seededRng(`${santaId}:${me}:${round}`)) : [];

// ---------------------------------------------------------------------------
// La flamme
// ---------------------------------------------------------------------------

const flameScope = (santaId: string, participantId: string) => `${santaId}:${participantId}:flame`;

/** La flamme circule une fois la Nuit des Krampus passée, si la partie a continué après elle. */
const flamesOn = (game: Pick<Game, "round" | "status">) =>
  game.round > NIGHT_ROUND || (game.round === NIGHT_ROUND && game.status === "playing");

async function loadFlames(db: Db, santaId: string): Promise<Flame[]> {
  const { data } = await db
    .from("magic_flames")
    .select("participant_id, giver, lit_round, passed_to, secret, created_at")
    .eq("santa_id", santaId);
  return (data ?? []).map((row) => {
    const value = decryptSecret(flameScope(santaId, row.participant_id), row.secret);
    const fields = typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {};
    const blown = typeof fields.blown === "number" ? fields.blown : null;
    return {
      holder: row.participant_id,
      giver: row.giver,
      litRound: row.lit_round,
      blownRound: blown,
      passedTo: row.passed_to,
      ...(fields.snuffed === true ? { snuffed: true } : {}),
      receivedAt: row.created_at,
    };
  });
}

/**
 * Les premières flammes, confiées par les lutins : aux joueurs épargnés par la Nuit, sinon à
 * deux Pères Noël tirés au sort (tirage fixe pour la partie).
 */
function firstFlames(santaId: string, roster: readonly Entry[]): string[] {
  const spared = roster.filter((r) => FIRST_FLAME_HOLDERS.has(r.id) && r.role === "pn");
  if (spared.length) return spared.map((r) => r.id);
  const hidden = roster.filter((r) => r.role === "pn" && !r.out);
  return shuffle(hidden, seededRng(`${santaId}:flame`))
    .slice(0, FIRST_FLAMES)
    .map((r) => r.id);
}

/** Flammes de la partie ; crée les premières si elles manquent encore. */
async function ensureFlames(db: Db, game: Game, roster: readonly Entry[]): Promise<Flame[]> {
  if (!flamesOn(game)) return [];
  const flames = await loadFlames(db, game.santa_id);
  if (flames.length) return flames;
  const seeds = firstFlames(game.santa_id, roster);
  if (!seeds.length) return [];
  const { error } = await db.from("magic_flames").upsert(
    seeds.map((id) => ({
      participant_id: id,
      santa_id: game.santa_id,
      giver: null,
      lit_round: NIGHT_ROUND,
      secret: encryptSecret(flameScope(game.santa_id, id), {}),
    })),
    { onConflict: "participant_id", ignoreDuplicates: true },
  );
  if (error) throw new Error(error.message);
  return loadFlames(db, game.santa_id);
}

export type FlameInput = { kind: "light" } | { kind: "blow" } | { kind: "pass"; target: string };
export type FlameResult = "ok" | "closed" | "invalid" | "taken";

/** Allumer sa bougie, souffler la flamme (Krampus) ou la confier à quelqu'un, une fois. */
export async function actFlame(
  santaId: string,
  participantId: string,
  input: FlameInput,
): Promise<FlameResult> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || game.status !== "playing" || !flamesOn(game)) return "closed";
  const round = game.round + 1;
  const roster = await loadRoster(db, santaId);
  const me = roster.find((r) => r.id === participantId);
  if (!me || (me.out && me.role === "gr")) return "closed";
  const flames = await ensureFlames(db, game, roster);
  const mine = flames.find((f) => f.holder === me.id);
  if (!mine) return "invalid";
  const state = flameState(mine);

  if (input.kind === "light") {
    if (state !== "received") return "invalid";
    const { data, error } = await db
      .from("magic_flames")
      .update({ lit_round: round })
      .eq("santa_id", santaId)
      .eq("participant_id", me.id)
      .is("lit_round", null)
      .select("participant_id");
    if (error) throw new Error(error.message);
    return data?.length ? "ok" : "invalid";
  }

  if (input.kind === "blow") {
    if (me.role !== "gr" || state !== "received") return "invalid";
    const { data, error } = await db
      .from("magic_flames")
      .update({ secret: encryptSecret(flameScope(santaId, me.id), { blown: round }) })
      .eq("santa_id", santaId)
      .eq("participant_id", me.id)
      .is("lit_round", null)
      .select("participant_id");
    if (error) throw new Error(error.message);
    return data?.length ? "ok" : "invalid";
  }

  if (state !== "lit" || mine.passedTo) return "invalid";
  if (!flameTargets(roster, flames, me.id).includes(input.target)) return "invalid";
  const { data: claimed, error: claimError } = await db
    .from("magic_flames")
    .update({ passed_to: input.target })
    .eq("santa_id", santaId)
    .eq("participant_id", me.id)
    .is("passed_to", null)
    .not("lit_round", "is", null)
    .select("participant_id");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) return "invalid";
  const { error } = await db.from("magic_flames").insert({
    participant_id: input.target,
    santa_id: santaId,
    giver: me.id,
    secret: encryptSecret(flameScope(santaId, input.target), {}),
  });
  if (error) {
    // Quelqu'un d'autre vient de lui confier une flamme : la mienne reste à confier.
    await db
      .from("magic_flames")
      .update({ passed_to: null })
      .eq("santa_id", santaId)
      .eq("participant_id", me.id);
    if (error.code === "23505") return "taken";
    throw new Error(error.message);
  }
  schedule(() => mailFlame(santaId, input.target));
  return "ok";
}

async function mailFlame(santaId: string, participantId: string): Promise<void> {
  const db = getServiceDb();
  const [{ data: santa }, roster] = await Promise.all([
    db.from("santas").select("title").eq("id", santaId).maybeSingle(),
    loadRoster(db, santaId),
  ]);
  const p = roster.find((r) => r.id === participantId);
  if (!santa || !p) return;
  const result = await sendMail(
    flameMail(p.email, p.firstName, { title: santa.title, url: personalUrl(santaId, p) }),
  );
  if (!result.ok) console.error("magic mail", p.id, result.error);
}

// ---------------------------------------------------------------------------
// Déroulé automatique
// ---------------------------------------------------------------------------

/** Fin d'une semaine : démasquage, sabotage, gazette, indice suivant, secrets personnels. */
async function resolveNext(db: Db, game: Game): Promise<void> {
  const round = game.round + 1;
  const roster = await loadRoster(db, game.santa_id);
  const { data: rows } = await db
    .from("magic_votes")
    .select("voter, target")
    .eq("santa_id", game.santa_id)
    .eq("round", round);
  const votes = validVotes(roster, rows ?? []);
  // La Magie s'est éteinte après la Nuit, des bougies brûlant encore : la partie continue.
  const dark = game.magic <= 0 && round > NIGHT_ROUND;
  // Manche de sanction (organisation) : les désignations des Krampus restent publiées dans la
  // gazette (`votes`) mais ne comptent pas, et la Magie ne baisse pas (docs § Manche de sanction).
  const sanction = game.sanction_round === round;
  // Coup de blizzard (organisation) : deux démasquages, perte du blizzard, dette possible.
  const blizzard = game.blizzard_round === round;
  const res: RoundResult & Partial<BlizzardResult> & { top: number; leaders: string[] } = blizzard
    ? resolveBlizzard({ round, magic: game.magic, startMagic: game.start_magic, players: roster, votes })
    : resolveRound({
        round,
        magic: game.magic,
        startMagic: game.start_magic,
        players: roster,
        votes,
        dark,
        sanction,
      });
  const { top, leaders } = res;
  const also = res.also ?? null;
  const names = displayNames(roster);
  const atouts = await loadAtouts(db, game.santa_id);
  // Fausse piste : le premier Krampus qui l'a préparée cette semaine remplace l'indice.
  const fake = atouts.find((a) => a.kind === "fausse_piste" && a.round === round && a.clue)?.clue;
  const after = roster.map((p) =>
    p.id === res.unmasked || p.id === also ? { ...p, out: true, outRound: round } : p,
  );

  const players: NonNullable<Commit["players"]> = [];
  if (res.unmasked) players.push({ id: res.unmasked, out_round: round, out_role: res.unmaskedRole! });
  if (also) players.push({ id: also, out_round: round, out_role: res.alsoRole! });
  const certs = round === CERT_ROUND && !res.end ? certificates(after, randomInt) : null;
  for (const [id, cert] of certs ?? []) {
    const p = after.find((x) => x.id === id)!;
    players.push({ id, secret: encryptSecret(scope(game.santa_id, id), { role: p.role, cert }) });
  }

  // La Nuit des Krampus : des Pères Noël cachés deviennent Krampus pour les semaines suivantes.
  // Leur sabotage ne compte qu'à partir de la semaine prochaine ; leur ancien secret est retiré.
  const night =
    round === NIGHT_ROUND && !res.end
      ? nightOfKrampus(after, res.after, round, NIGHT_SPARED, randomInt)
      : null;
  const recruits = new Set(night?.recruits ?? []);
  // En partant, les Krampus emportent de la Magie (docs/14-magie-de-noel.md § La Nuit des Krampus).
  const magic = night ? nightMagic(res.after, night.hidden) : Math.max(0, res.after);
  const projection = night ? Math.max(0, magic - night.hidden * SABOTAGE * (ROUNDS - round)) : 0;
  // La même nuit, les Krampus démasqués reviennent en jeu, Pères Noël. Annoncé dans la gazette.
  const returned = night ? after.filter((p) => p.out && p.role === "gr") : [];
  const back = new Map(returned.map((p) => [p.id, p.outRound!]));
  const next = after.map((p) =>
    recruits.has(p.id)
      ? { ...p, role: "gr" as const, since: round + 1, cert: null }
      : back.has(p.id)
        ? { ...p, role: "pn" as const, since: round + 1, caught: back.get(p.id)!, out: false, outRound: null }
        : p,
  );
  for (const id of recruits) {
    players.push({ id, secret: encryptSecret(scope(game.santa_id, id), { role: "gr", since: round + 1 }) });
  }
  for (const [id, caught] of back) {
    players.push({
      id,
      secret: encryptSecret(scope(game.santa_id, id), { role: "pn", since: round + 1, caught }),
    });
  }

  // La flamme : les premières flammes à la Nuit, puis le bilan de chaque semaine. Si la Magie
  // s'éteint alors que des bougies brûlent, la partie est suspendue jusqu'au Miracle (révélation).
  const seeds = night && recruits.size ? firstFlames(game.santa_id, next) : [];
  const flames =
    seeds.length > 0
      ? { lit: seeds.length, blown: 0 }
      : round > NIGHT_ROUND
        ? // Crée les premières flammes si personne n'est passé depuis la Nuit : elles comptent.
          flameStats(await ensureFlames(db, game, roster), round)
        : null;
  // Avant la dernière semaine, elle continue, Magie éteinte, jusqu'à la dernière semaine.
  // Blizzard : la dette (Magie sous zéro) n'est remboursée que s'il reste plus de bougies que de
  // points de dette.
  const debt = blizzard && res.after <= 0 ? res.after : 0;
  const candles = res.end === "zero" && round > NIGHT_ROUND && (flames?.lit ?? 0) + debt > 0;
  const held = candles && !dark && round < ROUNDS;
  const suspended = candles && !held;
  const end: Gazette["end"] = held ? null : suspended ? "suspended" : res.end;
  const winner = held || suspended ? null : res.winner;

  const gazette: Gazette = {
    round,
    before: res.before,
    after: magic,
    accusation: res.accusation,
    sabotage: res.sabotage,
    unmasked: res.unmasked ? { name: names.get(res.unmasked)!, role: res.unmaskedRole! } : null,
    missed: res.unmasked ? null : top === 0 ? "none" : leaders.length > 1 ? "tie" : "threshold",
    votes: votes.map((v) => ({ voter: names.get(v.voter)!, target: names.get(v.target)! })),
    clue: end ? null : (fake ?? makeClue(round + 1, next, randomInt)),
    certs: Boolean(certs?.size),
    ...(sanction ? { sanction: true } : {}),
    ...(blizzard
      ? {
          unmasked2: also ? { name: names.get(also)!, role: res.alsoRole! } : null,
          storm: res.storm ?? 0,
          ...(debt < 0 ? { debt } : {}),
        }
      : {}),
    ...(night
      ? {
          night: {
            recruits: recruits.size,
            hidden: night.hidden,
            projection,
            drain: res.after - magic,
            ...(returned.length ? { returned: returned.map((p) => names.get(p.id)!) } : {}),
          },
        }
      : {}),
    ...(flames ? { flames } : {}),
    ...(held ? { held: true } : {}),
    ...(dark ? { dark: true } : {}),
    winner,
    end,
  };
  const done = await commit(db, game, {
    game: { magic, round, ...(end ? { status: "over", ...(winner ? { winner } : {}) } : {}) },
    players,
    round: { round, data: gazette as unknown as Json },
  });
  if (done && seeds.length) await ensureFlames(db, { ...game, round, status: "playing" }, next);
}

/**
 * Résout tout ce qui est échu ; si une gazette est sortie, envoie ses mails après la réponse.
 * Sans effet s'il n'y a rien à faire. Ne lève pas.
 */
export async function advanceMagic(santaId: string, now = Date.now()): Promise<void> {
  const db = getServiceDb();
  try {
    let changed = false;
    for (let step = 0; step < 12; step++) {
      const game = await loadGame(db, santaId);
      if (!game) return;
      if (game.status === "waiting" && now >= new Date(game.starts_at).getTime()) {
        await commit(db, game, { game: { status: "playing" } });
      } else if (
        game.status === "playing" &&
        now >= roundEnd(game, game.round + 1) &&
        // Retenue : la dernière semaine reste close sans être résolue, jusqu'à la révélation.
        !(game.final_hold && game.round + 1 >= ROUNDS)
      ) {
        await resolveNext(db, game);
        changed = true;
      } else break;
    }
    if (changed) schedule(() => sendPendingMails(santaId));
  } catch (error) {
    console.error("advanceMagic", error instanceof Error ? error.message : error);
  }
}

/** Après la réponse quand c'est possible (page, action), tout de suite sinon (cron, tests). */
function schedule(task: () => Promise<void>) {
  const run = () =>
    task().catch((error) => console.error("magic mail", error instanceof Error ? error.message : error));
  try {
    after(run);
  } catch {
    void run();
  }
}

// ---------------------------------------------------------------------------
// Mails
// ---------------------------------------------------------------------------

function personalUrl(santaId: string, p: Entry): string | null {
  if (!p.tokenEnc) return null;
  const token = decryptToken(santaId, p.id, p.tokenEnc);
  return token ? `${siteUrl()}/lutins/moi/${token}/jeu` : null;
}

async function mailEveryone(
  db: Db,
  santaId: string,
  build: (p: Entry, url: string | null, title: string) => Parameters<typeof sendMail>[0],
) {
  const [{ data: santa }, roster] = await Promise.all([
    db.from("santas").select("title").eq("id", santaId).maybeSingle(),
    loadRoster(db, santaId),
  ]);
  if (!santa) return;
  for (const p of roster) {
    const result = await sendMail(build(p, personalUrl(santaId, p), santa.title));
    if (!result.ok) console.error("magic mail", p.id, result.error);
  }
}

/**
 * Mails en attente : la dernière gazette non envoyée (les plus anciennes, rattrapées d'un coup,
 * sont marquées sans envoi), puis la révélation. Chaque envoi est réservé en base avant de partir.
 */
// ---------------------------------------------------------------------------
// Coup de blizzard : l'épreuve des flocons (semaine `blizzard_round`)
// ---------------------------------------------------------------------------

const trialScope = (santaId: string, participantId: string) => `${santaId}:${participantId}:trial`;

/** Récompense chiffrée d'une épreuve réussie. */
type TrialReward = {
  /** Père Noël : deux noms, dont celui qui a soufflé une flamme. */
  clue?: BlowClue | null;
  /** Krampus : a réussi ; le souffle du blizzard attend que tous les Krampus cachés réussissent. */
  krampus?: true;
  /** Récompense spéciale (organisation) : une Loupe, `null` tant qu'elle n'est pas jouée. */
  loupe?: { targets: [string, string]; found: boolean; at: string } | null;
};

/** Bougies soufflées d'un coup quand tous les Krampus cachés ont réussi l'épreuve. */
const BLIZZARD_SNUFFS = 2;

/** Semaine de blizzard en cours, avant sa clôture. */
const blizzardOpen = (game: Game, now = Date.now()) =>
  game.status === "playing" && game.blizzard_round === game.round + 1 && now < roundEnd(game, game.round + 1);

/** L'épreuve se tente jusqu'à `trial_until` (sinon jusqu'à la clôture de la semaine). */
const trialOpen = (game: Game, now = Date.now()) =>
  blizzardOpen(game, now) && (!game.trial_until || now < new Date(game.trial_until).getTime());

async function loadTrial(db: Db, santaId: string, participantId: string) {
  const { data } = await db
    .from("magic_trials")
    .select("participant_id, round, sequence, finished_at, success, secret")
    .eq("santa_id", santaId)
    .eq("participant_id", participantId)
    .maybeSingle();
  return data;
}

function trialReward(santaId: string, participantId: string, stored: string | null): TrialReward {
  if (!stored) return {};
  const value = decryptSecret(trialScope(santaId, participantId), stored);
  return typeof value === "object" && value !== null ? (value as TrialReward) : {};
}

/** Krampus cachés de la partie, et combien ont réussi l'épreuve. */
async function krampusPact(db: Db, santaId: string, roster: readonly Entry[]) {
  const hidden = roster.filter((p) => p.role === "gr" && !p.out).map((p) => p.id);
  const { data } = await db
    .from("magic_trials")
    .select("participant_id")
    .eq("santa_id", santaId)
    .eq("success", true)
    .in("participant_id", hidden.length ? hidden : ["00000000-0000-0000-0000-000000000000"]);
  return { hidden, won: (data ?? []).length };
}

/**
 * Tous les Krampus cachés ont réussi l'épreuve : le blizzard souffle deux bougies allumées au
 * hasard, chez des joueurs qui ne sont pas ces Krampus. Une seule fois dans la semaine.
 */
async function blizzardSnuff(db: Db, game: Game, roster: readonly Entry[]): Promise<void> {
  const { hidden, won } = await krampusPact(db, game.santa_id, roster);
  if (!hidden.length || won < hidden.length) return;
  const flames = await loadFlames(db, game.santa_id);
  if (flames.some((f) => f.snuffed)) return;
  const lit = shuffle(
    flames.filter((f) => flameState(f) === "lit" && !hidden.includes(f.holder)),
    randomInt,
  ).slice(0, BLIZZARD_SNUFFS);
  for (const f of lit) {
    const { error } = await db
      .from("magic_flames")
      .update({
        secret: encryptSecret(flameScope(game.santa_id, f.holder), {
          blown: game.round + 1,
          snuffed: true,
        }),
      })
      .eq("santa_id", game.santa_id)
      .eq("participant_id", f.holder)
      .not("lit_round", "is", null);
    if (error) throw new Error(error.message);
  }
}

export type TrialStart = { sequence: number[] } | "closed" | "used";

/** Commence l'épreuve : une seule fois. Une épreuve déjà commencée et pas finie est perdue. */
export async function startTrial(santaId: string, participantId: string): Promise<TrialStart> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || !trialOpen(game)) return "closed";
  const roster = await loadRoster(db, santaId);
  const me = roster.find((r) => r.id === participantId);
  if (!me || !canVote(me)) return "closed";
  const sequence = trialSequence(randomInt);
  const { error } = await db.from("magic_trials").insert({
    participant_id: me.id,
    santa_id: santaId,
    round: game.round + 1,
    sequence: encodeSequence(sequence),
  });
  if (!error) return { sequence };
  if (error.code !== "23505") throw new Error(error.message);
  await db
    .from("magic_trials")
    .update({ finished_at: new Date().toISOString(), success: false })
    .eq("participant_id", me.id)
    .is("finished_at", null);
  return "used";
}

export type TrialFinish = "won" | "lost" | "closed" | "used";

/** Fin de l'épreuve : le serveur compare la suite saisie à la sienne. */
export async function finishTrial(
  santaId: string,
  participantId: string,
  input: readonly number[],
): Promise<TrialFinish> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || !trialOpen(game)) return "closed";
  const roster = await loadRoster(db, santaId);
  const me = roster.find((r) => r.id === participantId);
  if (!me || !canVote(me)) return "closed";
  const row = await loadTrial(db, santaId, me.id);
  if (!row || row.finished_at) return "used";
  const success = trialPassed(decodeSequence(row.sequence), input);
  const reward: TrialReward = {};
  const { data: prize } = await db
    .from("magic_players")
    .select("trial_prize")
    .eq("participant_id", me.id)
    .maybeSingle();
  if (success && me.role === "pn" && prize?.trial_prize === "loupe") {
    reward.loupe = null;
  } else if (success && me.role === "pn") {
    // Les flammes soufflées en refusant de les allumer, pas les bougies soufflées par le blizzard.
    const blows = (await loadFlames(db, santaId))
      .filter((f) => f.blownRound !== null && !f.snuffed && f.receivedAt)
      .map((f) => ({ holder: f.holder, receivedAt: f.receivedAt! }));
    const candidates = roster.filter((p) => !p.out).map((p) => p.id);
    reward.clue = blowClue(blows, candidates, me.id, randomInt);
  }
  if (success && me.role === "gr") reward.krampus = true;
  const { data: claimed, error } = await db
    .from("magic_trials")
    .update({
      finished_at: new Date().toISOString(),
      success,
      secret: encryptSecret(trialScope(santaId, me.id), reward),
    })
    .eq("participant_id", me.id)
    .is("finished_at", null)
    .select("participant_id");
  if (error) throw new Error(error.message);
  if (!claimed?.length) return "used";
  if (success && me.role === "gr") await blizzardSnuff(db, game, roster);
  return success ? "won" : "lost";
}

export type TrialLoupeResult = "ok" | "closed" | "used" | "invalid";

/** Récompense spéciale de l'épreuve : la Loupe, jouée une fois pendant la semaine. */
export async function playTrialLoupe(
  santaId: string,
  participantId: string,
  targets: [string, string],
): Promise<TrialLoupeResult> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  // Une Loupe pas jouée avant la fin de l'épreuve passe au vote de tous (Loupe collective).
  if (!game || !trialOpen(game)) return "closed";
  const roster = await loadRoster(db, santaId);
  const me = roster.find((r) => r.id === participantId);
  if (!me || !canVote(me)) return "closed";
  const [a, b] = targets;
  const valid = (id: string) => roster.some((r) => r.id === id && r.id !== me.id && !r.out);
  if (a === b || !valid(a) || !valid(b)) return "invalid";
  const row = await loadTrial(db, santaId, me.id);
  if (!row?.success || !row.secret) return "invalid";
  const reward = trialReward(santaId, me.id, row.secret);
  if (!("loupe" in reward)) return "invalid";
  if (reward.loupe) return "used";
  const round = game.round + 1;
  const alibis = new Set(
    (await loadAtouts(db, santaId))
      .filter((x) => x.kind === "alibi" && alibiWeeks(x.round).includes(round))
      .map((x) => x.participantId),
  );
  const found = loupeResult(roster, [a, b], alibis);
  const { data: claimed, error } = await db
    .from("magic_trials")
    .update({
      secret: encryptSecret(trialScope(santaId, me.id), {
        ...reward,
        loupe: { targets: [a, b], found, at: new Date().toISOString() },
      }),
    })
    .eq("participant_id", me.id)
    .eq("secret", row.secret)
    .select("participant_id");
  if (error) throw new Error(error.message);
  return claimed?.length ? "ok" : "used";
}

/** L'épreuve, sur la page du joueur ; `null` hors coup de blizzard. */
async function trialView(
  db: Db,
  game: Game,
  roster: readonly Entry[],
  me: Entry,
  names: Map<string, string>,
  flames: readonly Flame[],
): Promise<TrialView | null> {
  if (!game.blizzard_round || game.round + 1 < game.blizzard_round) return null;
  const snuffed = flames.filter((f) => f.snuffed).length;
  const base = { snuffed, until: game.trial_until };
  const row = await loadTrial(db, game.santa_id, me.id);
  if (!row) return { ...base, state: trialOpen(game) && canVote(me) ? "ready" : "closed" };
  if (!row.finished_at) return { ...base, state: "started" };
  if (!row.success) return { ...base, state: "lost" };
  const reward = trialReward(game.santa_id, me.id, row.secret);
  if (reward.krampus) {
    const { hidden, won } = await krampusPact(db, game.santa_id, roster);
    return { ...base, state: "won", pact: hidden.length && won >= hidden.length ? "done" : "waiting" };
  }
  if ("loupe" in reward) {
    const done = reward.loupe
      ? {
          names: [names.get(reward.loupe.targets[0]) ?? "?", names.get(reward.loupe.targets[1]) ?? "?"] as [
            string,
            string,
          ],
          found: reward.loupe.found,
        }
      : null;
    return {
      ...base,
      state: "won",
      loupe: {
        done,
        open: !done && trialOpen(game),
        targets: roster
          .filter((p) => p.id !== me.id && !p.out)
          .map((p) => ({ id: p.id, name: names.get(p.id)! })),
      },
    };
  }
  const clue = reward.clue
    ? {
        names: [names.get(reward.clue.names[0]) ?? "?", names.get(reward.clue.names[1]) ?? "?"] as [
          string,
          string,
        ],
        at: reward.clue.at,
      }
    : null;
  return { ...base, state: "won", clue };
}

/**
 * Rappel de l'épreuve aux joueurs qui peuvent la tenter et ne l'ont pas encore commencée.
 * Déclenché par l'organisation avec une clé à usage unique (empreinte dans `announce_key_hash`).
 */
export async function sendTrialReminder(
  santaId: string,
  key: string,
): Promise<{ sent: number; names: string[] } | { skipped: string }> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || !trialOpen(game)) return { skipped: "pas d'épreuve en cours" };
  const hash = createHash("sha256").update(key).digest("hex");
  if (!game.announce_key_hash || game.announce_key_hash !== hash) return { skipped: "clé refusée" };
  const { data: claimed } = await db
    .from("magic_games")
    .update({ announce_key_hash: null })
    .eq("santa_id", santaId)
    .eq("announce_key_hash", hash)
    .select("santa_id");
  if (!claimed?.length) return { skipped: "clé refusée" };
  const [roster, { data: santa }, { data: trials }] = await Promise.all([
    loadRoster(db, santaId),
    db.from("santas").select("title").eq("id", santaId).maybeSingle(),
    db.from("magic_trials").select("participant_id").eq("santa_id", santaId),
  ]);
  if (!santa) return { skipped: "secret santa introuvable" };
  const tried = new Set((trials ?? []).map((t) => t.participant_id));
  const names = displayNames(roster);
  const until = formatMoment(game.trial_until ?? new Date(roundEnd(game, game.round + 1)).toISOString());
  const sentTo: string[] = [];
  for (const p of roster.filter((r) => canVote(r) && !tried.has(r.id))) {
    const result = await sendMail(
      trialReminderMail(p.email, p.firstName, {
        title: santa.title,
        url: personalUrl(santaId, p),
        trialUntil: until,
      }),
    );
    if (result.ok) sentTo.push(names.get(p.id)!);
    else console.error("trial reminder", p.id, result.error);
  }
  return { sent: sentTo.length, names: sentTo };
}

/**
 * Le dernier soir, après la révélation : un mail par camp, avec des idées sans effet sur les
 * points. Déclenché par l'organisation avec une clé à usage unique, comme le rappel de l'épreuve.
 */
export async function sendLastFlame(
  santaId: string,
  key: string,
): Promise<{ sent: { pn: string[]; gr: string[] } } | { skipped: string }> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || game.status !== "revealed") return { skipped: "partie non révélée" };
  const hash = createHash("sha256").update(key).digest("hex");
  if (!game.announce_key_hash || game.announce_key_hash !== hash) return { skipped: "clé refusée" };
  const { data: claimed } = await db
    .from("magic_games")
    .update({ announce_key_hash: null })
    .eq("santa_id", santaId)
    .eq("announce_key_hash", hash)
    .select("santa_id");
  if (!claimed?.length) return { skipped: "clé refusée" };
  const [roster, { data: santa }] = await Promise.all([
    loadRoster(db, santaId),
    db.from("santas").select("title").eq("id", santaId).maybeSingle(),
  ]);
  if (!santa) return { skipped: "secret santa introuvable" };
  const names = displayNames(roster);
  const sent = { pn: [] as string[], gr: [] as string[] };
  for (const p of roster) {
    const result = await sendMail(
      lastFlameMail(p.email, p.firstName, { title: santa.title, url: personalUrl(santaId, p), role: p.role }),
    );
    if (result.ok) sent[p.role].push(names.get(p.id)!);
    else console.error("last flame", p.id, result.error);
  }
  return { sent };
}

// ---------------------------------------------------------------------------
// Bilan de l'épreuve et Loupe collective
// ---------------------------------------------------------------------------

/** L'épreuve est close, la semaine de blizzard continue, et le bilan n'est pas parti. */
const trialReportDue = (game: Game, now = Date.now()) =>
  !game.trial_report_at && !!game.trial_until && blizzardOpen(game, now) && !trialOpen(game, now);

const loupeVoteOn = (game: Game) => !!game.trial_report_at && game.loupe_vote_count > 0;

const loupeVoteOpen = (game: Game, now = Date.now()) =>
  game.status === "playing" &&
  loupeVoteOn(game) &&
  !game.loupe_vote_closed_at &&
  !!game.loupe_vote_until &&
  now < new Date(game.loupe_vote_until).getTime();

const loupeCloseDue = (game: Game, now = Date.now()) =>
  loupeVoteOn(game) &&
  !game.loupe_vote_closed_at &&
  !!game.loupe_vote_until &&
  now >= new Date(game.loupe_vote_until).getTime();

type LoupeVoteStored = { targets: string[]; counts: Record<string, number>; found: boolean; votes: number };

async function loadLoupeBallots(db: Db, santaId: string, roster: readonly Entry[]) {
  const { data } = await db.from("magic_loupe_votes").select("voter, targets").eq("santa_id", santaId);
  const voters = new Set(roster.filter(canVote).map((r) => r.id));
  return (data ?? []).filter((b) => voters.has(b.voter));
}

export type TrialReport =
  | {
      sent: number;
      recipients: number;
      total: number;
      done: number;
      won: number;
      lost: number;
      krampusBoth: boolean;
      snuffed: number;
      lit: number;
      allPlayed: boolean;
      loupes: number;
    }
  | { skipped: string };

/**
 * À la clôture de l'épreuve : bilan à tous (tentatives, réussites, bougies, pouvoirs), une seule
 * fois. Une Loupe pas encore jouée passe au vote de tous jusqu'à `loupe_vote_until`.
 */
export async function sendTrialReport(santaId: string, now = Date.now()): Promise<TrialReport> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || !game.trial_until || !blizzardOpen(game, now))
    return { skipped: "pas de coup de blizzard en cours" };
  if (trialOpen(game, now)) return { skipped: "épreuve encore ouverte" };
  if (game.trial_report_at) return { skipped: "bilan déjà envoyé" };
  const at = new Date(now).toISOString();
  // Une épreuve commencée et pas finie est perdue.
  const { error: lostError } = await db
    .from("magic_trials")
    .update({ finished_at: at, success: false })
    .eq("santa_id", santaId)
    .is("finished_at", null);
  if (lostError) throw new Error(lostError.message);
  const roster = await loadRoster(db, santaId);
  const [{ data: trials }, atouts, flames, { data: santa }] = await Promise.all([
    db.from("magic_trials").select("participant_id, success, secret").eq("santa_id", santaId),
    loadAtouts(db, santaId),
    loadFlames(db, santaId),
    db.from("santas").select("title").eq("id", santaId).maybeSingle(),
  ]);
  if (!santa) return { skipped: "secret santa introuvable" };
  const voters = roster.filter(canVote);
  const voterIds = new Set(voters.map((v) => v.id));
  const rows = (trials ?? []).filter((t) => voterIds.has(t.participant_id));
  const won = rows.filter((t) => t.success).length;
  const hidden = roster.filter((p) => p.role === "gr" && !p.out).map((p) => p.id);
  const krampusWon = rows.filter((t) => t.success && hidden.includes(t.participant_id)).length;
  // Pouvoirs : celui du rôle actuel de chaque joueur encore actif, et les Loupes de l'épreuve.
  const unplayed = voters.filter(
    (p) => !atouts.some((a) => a.participantId === p.id && currentRole(p, a.round)),
  );
  const trialLoupes = rows.filter(
    (t) => t.success && trialReward(santaId, t.participant_id, t.secret).loupe === null,
  ).length;
  const loupes = unplayed.filter((p) => p.role === "pn").length + trialLoupes;
  const voteUntil = game.loupe_vote_until ?? new Date(roundEnd(game, game.round + 1)).toISOString();
  const { data: claimed, error } = await db
    .from("magic_games")
    .update({
      trial_report_at: at,
      loupe_vote_count: loupes,
      ...(loupes > 0 ? { loupe_vote_until: voteUntil } : {}),
    })
    .eq("santa_id", santaId)
    .is("trial_report_at", null)
    .select("santa_id");
  if (error) throw new Error(error.message);
  if (!claimed?.length) return { skipped: "bilan déjà envoyé" };
  const facts = {
    done: rows.length,
    total: voters.length,
    won,
    lost: rows.length - won,
    krampusBoth: hidden.length > 0 && krampusWon >= hidden.length,
    snuffed: flames.filter((f) => f.snuffed).length,
    lit: flames.filter((f) => flameState(f) === "lit").length,
    allPlayed: unplayed.length === 0 && trialLoupes === 0,
    loupes,
  };
  const deadline = formatMoment(new Date(roundEnd(game, game.round + 1)).toISOString());
  // Le joueur à qui la main est tendue reçoit son offre à la place du bilan.
  const offered = redemptionConfig(game)?.participant;
  const recipients = roster.filter((p) => p.id !== offered);
  let sent = 0;
  for (const p of recipients) {
    const result = await sendMail(
      trialReportMail(p.email, p.firstName, {
        ...facts,
        voteUntil: loupes > 0 ? formatMoment(voteUntil) : null,
        title: santa.title,
        url: personalUrl(santaId, p),
        deadline,
        canVote: canVote(p),
      }),
    );
    if (result.ok) sent++;
    else console.error("trial report", p.id, result.error);
  }
  return { sent, recipients: recipients.length, ...facts };
}

export type LoupeVoteResult = "ok" | "closed" | "used" | "invalid";

/** Vote pour la Loupe collective : deux joueurs, une seule fois, sans retour. */
export async function castLoupeVote(
  santaId: string,
  participantId: string,
  targets: [string, string],
): Promise<LoupeVoteResult> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || !loupeVoteOpen(game)) return "closed";
  const roster = await loadRoster(db, santaId);
  const me = roster.find((r) => r.id === participantId);
  if (!me || !canVote(me)) return "closed";
  const [a, b] = targets;
  const valid = (id: string) => roster.some((r) => r.id === id && r.id !== me.id && canBeTargeted(r));
  if (a === b || !valid(a) || !valid(b)) return "invalid";
  const { error } = await db
    .from("magic_loupe_votes")
    .insert({ santa_id: santaId, voter: me.id, targets: [a, b] });
  if (error?.code === "23505") return "used";
  if (error) throw new Error(error.message);
  // Tout le monde a voté : le vote se clôt tout de suite.
  const ballots = await loadLoupeBallots(db, santaId, roster);
  if (ballots.length >= roster.filter(canVote).length)
    schedule(async () => void (await closeLoupeVote(santaId)));
  return "ok";
}

export type LoupeCloseReport =
  { sent: number; names: string[]; found: boolean; votes: number } | { skipped: string };

/** Clôture de la Loupe collective (échéance passée ou tout le monde a voté), résultat à tous. */
export async function closeLoupeVote(santaId: string, now = Date.now()): Promise<LoupeCloseReport> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || !loupeVoteOn(game)) return { skipped: "pas de Loupe collective" };
  if (game.loupe_vote_closed_at) return { skipped: "vote déjà clos" };
  const roster = await loadRoster(db, santaId);
  const ballots = await loadLoupeBallots(db, santaId, roster);
  const due =
    (game.loupe_vote_until && now >= new Date(game.loupe_vote_until).getTime()) ||
    ballots.length >= roster.filter(canVote).length;
  if (!due) return { skipped: "vote en cours" };
  const { data: claimed, error } = await db
    .from("magic_games")
    .update({ loupe_vote_closed_at: new Date(now).toISOString() })
    .eq("santa_id", santaId)
    .is("loupe_vote_closed_at", null)
    .select("santa_id");
  if (error) throw new Error(error.message);
  if (!claimed?.length) return { skipped: "vote déjà clos" };
  const { targets, counts } = loupeVoteTargets(ballots);
  const round = game.blizzard_round ?? game.round + 1;
  const alibis = new Set(
    (await loadAtouts(db, santaId))
      .filter((x) => x.kind === "alibi" && alibiWeeks(x.round).includes(round))
      .map((x) => x.participantId),
  );
  const found = targets.length > 0 && loupeResult(roster, targets, alibis);
  const stored: LoupeVoteStored = { targets, counts, found, votes: ballots.length };
  const { error: saveError } = await db
    .from("magic_games")
    .update({ loupe_vote_result: stored as unknown as Json })
    .eq("santa_id", santaId);
  if (saveError) throw new Error(saveError.message);
  const [{ data: santa }] = await Promise.all([
    db.from("santas").select("title").eq("id", santaId).maybeSingle(),
  ]);
  const names = displayNames(roster);
  const examined = targets.map((id) => names.get(id) ?? "?");
  const deadline = formatMoment(new Date(roundEnd(game, round)).toISOString());
  let sent = 0;
  for (const p of roster) {
    const result = await sendMail(
      loupeResultMail(p.email, p.firstName, {
        title: santa?.title ?? "Secret Santa",
        url: personalUrl(santaId, p),
        names: examined,
        found,
        deadline,
      }),
    );
    if (result.ok) sent++;
    else console.error("loupe result", p.id, result.error);
  }
  return { sent, names: examined, found, votes: ballots.length };
}

async function loupeVoteView(
  db: Db,
  game: Game,
  roster: readonly Entry[],
  me: Entry,
  names: Map<string, string>,
): Promise<LoupeVoteView | null> {
  if (!loupeVoteOn(game)) return null;
  const ballots = await loadLoupeBallots(db, game.santa_id, roster);
  const mine = ballots.find((b) => b.voter === me.id);
  const stored = game.loupe_vote_result as unknown as LoupeVoteStored | null;
  return {
    count: game.loupe_vote_count,
    canVote: canVote(me),
    open: !mine && canVote(me) && loupeVoteOpen(game),
    mine: mine ? [names.get(mine.targets[0]!) ?? "?", names.get(mine.targets[1]!) ?? "?"] : null,
    votes: ballots.length,
    total: roster.filter(canVote).length,
    until: game.loupe_vote_until,
    targets: roster
      .filter((p) => p.id !== me.id && canBeTargeted(p))
      .map((p) => ({ id: p.id, name: names.get(p.id)! })),
    result: stored ? { names: stored.targets.map((id) => names.get(id) ?? "?"), found: stored.found } : null,
    closed: !!game.loupe_vote_closed_at,
  };
}

// ---------------------------------------------------------------------------
// Main tendue : offre de l'organisation à un joueur démasqué (réglage en base)
// ---------------------------------------------------------------------------

type StoryText = { subject: string; heading: string; paragraphs: string[]; cta: string };

type RedemptionConfig = {
  participant: string;
  offerAt: string;
  until: string;
  question: string;
  yesLabel: string;
  noLabel: string;
  offer: StoryText;
  /** Effets du oui : le joueur devient Père Noël ; sa voix est posée par les lutins. */
  yes: { page: string; mail: StoryText };
  no: { page: string; mail: StoryText };
  silence: { page: string; mail: StoryText };
};

function redemptionConfig(game: Pick<Game, "redemption">): RedemptionConfig | null {
  const c = game.redemption as unknown as RedemptionConfig | null;
  return c && typeof c === "object" && typeof c.participant === "string" ? c : null;
}

const redemptionOfferDue = (game: Game, now = Date.now()) => {
  const c = redemptionConfig(game);
  return (
    !!c &&
    game.status === "playing" &&
    !game.redemption_sent_at &&
    now >= new Date(c.offerAt).getTime() &&
    now < new Date(c.until).getTime()
  );
};

const redemptionExpired = (game: Game, now = Date.now()) => {
  const c = redemptionConfig(game);
  return !!c && game.status === "playing" && !game.redemption_choice && now >= new Date(c.until).getTime();
};

/** Après un oui, le joueur ne désigne plus et ne joue pas de pouvoir : les lutins l'ont fait. */
const redemptionLocked = (game: Game, participantId: string) =>
  game.redemption_choice === "yes" && redemptionConfig(game)?.participant === participantId;

function redemptionView(game: Game, participantId: string): RedemptionView | null {
  const c = redemptionConfig(game);
  if (!c || c.participant !== participantId) return null;
  if (!game.redemption_sent_at && !game.redemption_choice) return null;
  const choice = game.redemption_choice as "yes" | "no" | "silence" | null;
  return {
    state: choice ?? "offer",
    until: c.until,
    question: c.question,
    yes: c.yesLabel,
    no: c.noLabel,
    outcome: choice ? c[choice].page : null,
  };
}

export type RedemptionReport = { sent: number } | { skipped: string };

/** Envoie l'offre au joueur visé, une fois, à `offerAt`. */
export async function sendRedemptionOffer(santaId: string, now = Date.now()): Promise<RedemptionReport> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || !redemptionOfferDue(game, now)) return { skipped: "pas d'offre à envoyer" };
  const c = redemptionConfig(game)!;
  const { data: claimed, error } = await db
    .from("magic_games")
    .update({ redemption_sent_at: new Date(now).toISOString() })
    .eq("santa_id", santaId)
    .is("redemption_sent_at", null)
    .select("santa_id");
  if (error) throw new Error(error.message);
  if (!claimed?.length) return { skipped: "offre déjà envoyée" };
  const [roster, { data: santa }] = await Promise.all([
    loadRoster(db, santaId),
    db.from("santas").select("title").eq("id", santaId).maybeSingle(),
  ]);
  const p = roster.find((r) => r.id === c.participant);
  if (!p) return { skipped: "joueur introuvable" };
  const result = await sendMail(
    storyMail(p.email, p.firstName, {
      ...c.offer,
      title: santa?.title ?? "Secret Santa",
      url: personalUrl(santaId, p),
      clue: { label: "Réponse attendue avant", text: formatMoment(c.until) },
    }),
  );
  if (!result.ok) console.error("redemption offer", p.id, result.error);
  return { sent: result.ok ? 1 : 0 };
}

export type RedemptionResult = "ok" | "closed" | "used";

/** Réponse du joueur visé : une seule, sans retour. */
export async function answerRedemption(
  santaId: string,
  participantId: string,
  choice: "yes" | "no",
): Promise<RedemptionResult> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  const c = game ? redemptionConfig(game) : null;
  if (!game || !c || c.participant !== participantId || game.status !== "playing") return "closed";
  if (!game.redemption_sent_at || Date.now() >= new Date(c.until).getTime()) return "closed";
  if (game.redemption_choice) return "used";
  return (await decideRedemption(db, game, c, choice)) ? "ok" : "used";
}

/** Sans réponse à l'échéance : les lutins prennent le silence pour un refus. */
export async function expireRedemption(santaId: string, now = Date.now()): Promise<RedemptionReport> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || !redemptionExpired(game, now)) return { skipped: "pas d'échéance passée" };
  const done = await decideRedemption(db, game, redemptionConfig(game)!, "silence");
  return done ? { sent: 1 } : { skipped: "déjà décidé" };
}

async function decideRedemption(
  db: Db,
  game: Game,
  c: RedemptionConfig,
  choice: "yes" | "no" | "silence",
): Promise<boolean> {
  const santaId = game.santa_id;
  const { data: claimed, error } = await db
    .from("magic_games")
    .update({ redemption_choice: choice, redemption_decided_at: new Date().toISOString() })
    .eq("santa_id", santaId)
    .is("redemption_choice", null)
    .select("santa_id");
  if (error) throw new Error(error.message);
  if (!claimed?.length) return false;
  const roster = await loadRoster(db, santaId);
  const me = roster.find((r) => r.id === c.participant);
  const round = game.round + 1;
  if (choice === "yes" && me) {
    // Père Noël à partir de cette semaine ; il reste démasqué (on ne peut plus le désigner).
    const secret: Secret = {
      role: "pn",
      ...(me.cert ? { cert: me.cert } : {}),
      since: round,
      ...(me.caught !== null ? { caught: me.caught } : {}),
    };
    const { error: roleError } = await db
      .from("magic_players")
      .update({ secret: encryptSecret(scope(santaId, me.id), secret) })
      .eq("santa_id", santaId)
      .eq("participant_id", me.id);
    if (roleError) throw new Error(roleError.message);
    // Sa voix : le Krampus caché le moins désigné à cet instant (au hasard entre ex aequo).
    const hidden = roster.filter((p) => p.role === "gr" && !p.out && p.id !== me.id);
    const { data: votes } = await db
      .from("magic_votes")
      .select("voter, target")
      .eq("santa_id", santaId)
      .eq("round", round);
    const count = (id: string) => (votes ?? []).filter((v) => v.target === id && v.voter !== me.id).length;
    const least = Math.min(...hidden.map((p) => count(p.id)));
    const pool = hidden.filter((p) => count(p.id) === least);
    const target = pool.length ? pool[randomInt(pool.length)]! : null;
    if (target) {
      const { error: voteError } = await db
        .from("magic_votes")
        .upsert({ santa_id: santaId, round, voter: me.id, target: target.id });
      if (voteError) throw new Error(voteError.message);
    }
  }
  const { data: santa } = await db.from("santas").select("title").eq("id", santaId).maybeSingle();
  const deadline = formatMoment(new Date(roundEnd(game, round)).toISOString());
  const mail = c[choice].mail;
  for (const p of roster) {
    const result = await sendMail(
      storyMail(p.email, p.firstName, {
        ...mail,
        title: santa?.title ?? "Secret Santa",
        url: personalUrl(santaId, p),
        clue: { label: "Fin des désignations", text: deadline },
      }),
    );
    if (!result.ok) console.error("redemption mail", p.id, result.error);
  }
  return true;
}

export type AnnouncementReport = { sent: number; total: number } | { skipped: string };

/** Annonce du coup de blizzard à chaque participant, avec son lien personnel vers le jeu. */
export async function sendBlizzardAnnouncement(santaId: string, key?: string): Promise<AnnouncementReport> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || !trialOpen(game)) return { skipped: "pas d'épreuve en cours" };
  if (key !== undefined) {
    const hash = createHash("sha256").update(key).digest("hex");
    if (!game.announce_key_hash || game.announce_key_hash !== hash) return { skipped: "clé refusée" };
  }
  // Une seule annonce : on la réserve avant d'envoyer, et la clé ne sert qu'une fois.
  const { data: claimed, error: claimError } = await db
    .from("magic_games")
    .update({ announced_at: new Date().toISOString(), announce_key_hash: null })
    .eq("santa_id", santaId)
    .is("announced_at", null)
    .select("santa_id");
  if (claimError) throw new Error(claimError.message);
  if (!claimed?.length) return { skipped: "annonce déjà envoyée" };
  const round = game.round + 1;
  const [{ data: santa }, { data: rows, error }] = await Promise.all([
    db.from("santas").select("title").eq("id", santaId).maybeSingle(),
    db
      .from("santa_participants")
      .select("id, first_name, email, token_enc")
      .eq("santa_id", santaId)
      .not("assignment", "is", null)
      .order("position"),
  ]);
  if (error) throw new Error(error.message);
  if (!santa) return { skipped: "secret santa introuvable" };
  const deadline = formatMoment(new Date(roundEnd(game, round)).toISOString());
  const people = rows ?? [];
  let sent = 0;
  for (const p of people) {
    const token = p.token_enc ? decryptToken(santaId, p.id, p.token_enc) : null;
    const result = await sendMail(
      blizzardMail(p.email, p.first_name, {
        title: santa.title,
        url: token ? `${siteUrl()}/lutins/moi/${token}/jeu` : null,
        deadline,
        trialUntil: game.trial_until ? formatMoment(game.trial_until) : deadline,
      }),
    );
    if (result.ok) sent++;
    else console.error("blizzard mail", p.id, result.error);
  }
  return { sent, total: people.length };
}

// ---------------------------------------------------------------------------
// Rappel avant la clôture
// ---------------------------------------------------------------------------

export type ReminderReport = { sent: number; total: number; renewed: number } | { skipped: string };

/**
 * Rappel de la semaine en cours, avant sa clôture, à chaque participant, avec son lien
 * personnel. Les participants marqués `renew_link` reçoivent un lien neuf : l'ancien ne vaut
 * plus. Le lien neuf n'est gardé que si le mail est parti ; sinon l'ancien est rétabli et la
 * marque reste, pour un prochain essai.
 */
export async function sendReminder(santaId: string, now = Date.now()): Promise<ReminderReport> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || game.status !== "playing") return { skipped: "partie non active" };
  const round = game.round + 1;
  const deadline = roundEnd(game, round);
  if (now >= deadline) return { skipped: "semaine close" };
  const [{ data: santa }, { data: rows, error }] = await Promise.all([
    db.from("santas").select("title").eq("id", santaId).maybeSingle(),
    db
      .from("santa_participants")
      .select("id, first_name, email, token_hash, token_enc, renew_link")
      .eq("santa_id", santaId)
      .not("assignment", "is", null)
      .order("position"),
  ]);
  if (error) throw new Error(error.message);
  if (!santa) return { skipped: "secret santa introuvable" };
  const when = formatMoment(new Date(deadline).toISOString());
  const people = rows ?? [];
  let sent = 0;
  let renewed = 0;
  for (const p of people) {
    let token = p.token_enc ? decryptToken(santaId, p.id, p.token_enc) : null;
    let fresh = false;
    if (p.renew_link) {
      const next = newToken();
      const { data: claimed, error: renewError } = await db
        .from("santa_participants")
        .update({
          token_hash: hashToken(next),
          token_enc: encryptToken(santaId, p.id, next),
          renew_link: false,
        })
        .eq("id", p.id)
        .eq("santa_id", santaId)
        .eq("renew_link", true)
        .select("id");
      if (renewError) console.error("reminder renew", p.id, renewError.message);
      else if (claimed?.length) {
        token = next;
        fresh = true;
      }
    }
    const base = token ? `${siteUrl()}/lutins/moi/${token}` : null;
    const result = await sendMail(
      reminderMail(p.email, p.first_name, {
        title: santa.title,
        url: base ? `${base}/jeu` : null,
        round,
        deadline: when,
        ...(fresh && base ? { renewed: { tirageUrl: base } } : {}),
      }),
    );
    if (result.ok) {
      sent++;
      if (fresh) renewed++;
    } else {
      console.error("reminder mail", p.id, result.error);
      if (fresh) {
        // Le lien neuf n'est pas parti : l'ancien redevient valable, la marque reste.
        const { error: restoreError } = await db
          .from("santa_participants")
          .update({ token_hash: p.token_hash, token_enc: p.token_enc, renew_link: true })
          .eq("id", p.id)
          .eq("santa_id", santaId);
        if (restoreError) console.error("reminder restore", p.id, restoreError.message);
      }
    }
  }
  return { sent, total: people.length, renewed };
}

export async function sendPendingMails(santaId: string): Promise<void> {
  const db = getServiceDb();
  const now = new Date().toISOString();
  const { data: claimed } = await db
    .from("magic_rounds")
    .update({ mailed_at: now })
    .eq("santa_id", santaId)
    .is("mailed_at", null)
    .select("round, data");
  const latest = (claimed ?? []).sort((a, b) => b.round - a.round)[0];
  if (latest) {
    const gazette = latest.data as unknown as Gazette;
    const game = await loadGame(db, santaId);
    // Avec un film de révélation, la gazette finale ne part pas : le résultat se découvre dans le film.
    if (game && !(gazette.end && (await hasRevealFilm(santaId)))) {
      await mailEveryone(db, santaId, (p, url, title) =>
        gazette.round === 0
          ? openingMail(p.email, p.firstName, { title, url, startsAt: game.starts_at, gazette })
          : gazetteMail(p.email, p.firstName, {
              title,
              url,
              gazette,
              recruited: Boolean(gazette.night) && p.role === "gr" && p.since === gazette.round + 1,
              returned: Boolean(gazette.night) && p.role === "pn" && p.since === gazette.round + 1,
            }),
      );
    }
  }
  const { data: reveal } = await db
    .from("magic_games")
    .update({ reveal_mailed_at: now })
    .eq("santa_id", santaId)
    .eq("status", "revealed")
    .is("reveal_mailed_at", null)
    .select("winner, reveal, magic, round")
    .maybeSingle();
  if (reveal && (await hasRevealFilm(santaId))) {
    await mailEveryone(db, santaId, (p, url, title) => revealFilmMail(p.email, p.firstName, { title, url }));
  } else if (reveal) {
    const { data: miracleRow } = await db
      .from("magic_rounds")
      .select("data")
      .eq("santa_id", santaId)
      .eq("round", reveal.round + 1)
      .maybeSingle();
    const miracleGazette = miracleRow?.data as unknown as Gazette | undefined;
    const miracle =
      miracleGazette?.end === "miracle"
        ? { lit: miracleGazette.flames?.lit ?? 0, magic: reveal.magic }
        : null;
    const rows = Array.isArray(reveal.reveal) ? (reveal.reveal as unknown as RevealRow[]) : [];
    const podium = rows
      .filter((r) => typeof r.points === "number")
      .slice(0, 3)
      .map((r) => ({ name: r.name, points: r.points! }));
    await mailEveryone(db, santaId, (p, url, title) =>
      revealMail(p.email, p.firstName, { title, url, winner: reveal.winner as Role | null, podium, miracle }),
    );
  }
}

// ---------------------------------------------------------------------------
// Joueur
// ---------------------------------------------------------------------------

export async function buildMagicView(
  santaId: string,
  title: string,
  participantId: string,
): Promise<MagicView | null> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game) return null;
  const roster = await loadRoster(db, santaId);
  const me = roster.find((r) => r.id === participantId);
  if (!me) return null;
  const playing = game.status === "playing";
  const round = playing ? game.round + 1 : null;
  const [{ data: gazettes }, { data: votes }] = await Promise.all([
    db.from("magic_rounds").select("data").eq("santa_id", santaId).order("round", { ascending: false }),
    round
      ? db.from("magic_votes").select("voter, target").eq("santa_id", santaId).eq("round", round)
      : Promise.resolve({ data: [] as Vote[] }),
  ]);
  const names = displayNames(roster);
  const current = validVotes(roster, votes ?? []);
  const [atouts, { data: notes }, history] = await Promise.all([
    loadAtouts(db, santaId),
    db.from("magic_notes").select("target, mark").eq("santa_id", santaId).eq("owner", participantId),
    resolvedRounds(db, game),
  ]);
  // Un Père Noël ne voit pas encore le flair porté sur un joueur au rôle caché : il le trahirait.
  const revealed = game.status === "revealed";
  const outIds = new Set(roster.filter((r) => r.out).map((r) => r.id));
  const myLines = (playerPoints(roster, history, sanctionedRounds(game)).get(me.id) ?? []).filter(
    (l) => revealed || me.role === "gr" || l.kind !== "flair" || (l.target && outIds.has(l.target)),
  );
  // Après la révélation, les points figés au classement font foi (corrections et bonus compris).
  const revealRows = revealed && Array.isArray(game.reveal) ? (game.reveal as unknown as RevealRow[]) : null;
  const frozen = revealRows?.find((r) => r.id === me.id)?.lines ?? null;
  const flames = await ensureFlames(db, game, roster);
  const myFlame = flames.find((f) => f.holder === me.id) ?? null;
  // Un pouvoir par rôle : celui du rôle actuel, et pour mémoire celui de l'ancien rôle.
  const mine = atouts.find((a) => a.participantId === participantId && currentRole(me, a.round));
  const old = atouts.find((a) => a.participantId === participantId && !currentRole(me, a.round));
  const played = (a: Atout) => ({
    kind: a.kind,
    round: a.round,
    ...(a.targets && a.found !== undefined
      ? {
          loupe: {
            names: [names.get(a.targets[0])!, names.get(a.targets[1])!] as [string, string],
            found: a.found,
          },
        }
      : {}),
    ...(a.clue ? { clue: a.clue } : {}),
  });
  const before = old ? { before: played(old) } : {};
  let atout: AtoutView;
  if (mine) {
    atout = { state: "used", ...played(mine), ...before };
  } else if (!playing || (me.out && me.role === "gr") || redemptionLocked(game, me.id)) {
    atout = { state: "locked", ...before };
  } else {
    atout = {
      ...before,
      state: "ready",
      options: me.role === "gr" ? fakeOptions(santaId, me.id, round!, roster) : [],
      fakeTaken: me.role === "gr" && atouts.some((a) => a.kind === "fausse_piste" && a.round === round),
    };
  }
  const trial = await trialView(db, game, roster, me, names, flames);
  const loupeVote = await loupeVoteView(db, game, roster, me, names);
  const redemption = redemptionView(game, me.id);
  if (redemptionOfferDue(game)) schedule(async () => void (await sendRedemptionOffer(santaId)));
  if (redemptionExpired(game)) schedule(async () => void (await expireRedemption(santaId)));
  // Échéances passées sans cron : le bilan et le résultat de la Loupe partent après la réponse.
  if (trialReportDue(game)) schedule(async () => void (await sendTrialReport(santaId)));
  if (loupeCloseDue(game)) schedule(async () => void (await closeLoupeVote(santaId)));
  return {
    title,
    status: game.status as MagicView["status"],
    startsAt: game.starts_at,
    roundDays: game.round_days,
    startMagic: game.start_magic,
    magic: game.magic,
    round,
    deadline: round ? new Date(roundEnd(game, round)).toISOString() : null,
    winner: game.winner as Role | null,
    threshold: threshold(roster.length),
    me: {
      role: me.role,
      out: me.out,
      recruited: me.since !== null && me.role === "gr",
      returned: me.since !== null && me.role === "pn",
      cert: me.cert ? (names.get(me.cert) ?? null) : null,
      accomplices:
        me.role === "gr"
          ? roster
              .filter((r) => r.role === "gr" && r.id !== me.id)
              .map((r) => ({ name: names.get(r.id)!, out: r.out }))
          : [],
    },
    players: roster.map((r) => ({
      id: r.id,
      name: names.get(r.id)!,
      me: r.id === me.id,
      out: r.out ? (r.outRole ?? r.role) : null,
      outRound: r.outRound,
    })),
    vote: {
      mine: current.find((v) => v.voter === me.id)?.target ?? null,
      voters: current.length,
      open: playing && canVote(me) && !redemptionLocked(game, me.id),
    },
    atout,
    notes: Object.fromEntries((notes ?? []).map((n) => [n.target, n.mark as NoteMark])),
    flame: flamesOn(game)
      ? {
          state: myFlame ? (myFlame.snuffed ? "snuffed" : flameState(myFlame)) : "none",
          passedTo: myFlame?.passedTo ? (names.get(myFlame.passedTo) ?? null) : null,
          canBlow: me.role === "gr" && !me.out,
          open: playing && !(me.out && me.role === "gr"),
          targets: flameTargets(roster, flames, me.id).map((id) => ({ id, name: names.get(id)! })),
        }
      : null,
    trial,
    loupeVote,
    redemption,
    gazettes: (gazettes ?? []).map((g) => g.data as unknown as Gazette),
    points: {
      total: frozen ? pointTotal(frozen) : pointTotal(myLines),
      lines:
        frozen ??
        myLines.map((l) => ({
          kind: l.kind,
          round: l.round,
          points: l.points,
          target: l.target ? (names.get(l.target) ?? null) : null,
        })),
      pending: me.role === "pn" && !revealed,
    },
    reveal: revealRows,
    backstage: revealed ? buildBackstage({ players: roster, names, flames, atouts }) : null,
  };
}

/** Résumé du jeu pour la page du tirage d'un joueur ; `null` s'il n'y a pas de jeu. */
export async function magicTeaser(santaId: string, participantId: string): Promise<MagicTeaser | null> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game) return null;
  const round = game.status === "playing" ? game.round + 1 : null;
  const [{ data: me }, { count }] = await Promise.all([
    db
      .from("magic_players")
      .select("out_role, secret")
      .eq("santa_id", santaId)
      .eq("participant_id", participantId)
      .maybeSingle(),
    round
      ? db
          .from("magic_votes")
          .select("voter", { count: "exact", head: true })
          .eq("santa_id", santaId)
          .eq("round", round)
          .eq("voter", participantId)
      : Promise.resolve({ count: 0 }),
  ]);
  if (!me) return null;
  return {
    status: game.status as MagicTeaser["status"],
    round,
    magic: game.magic,
    startMagic: game.start_magic,
    startsAt: game.starts_at,
    deadline: round ? new Date(roundEnd(game, round)).toISOString() : null,
    voted: Boolean(count),
    // Un Krampus démasqué revenu en jeu désigne de nouveau.
    canVote:
      me.out_role !== "gr" ||
      parseSecret(decryptSecret(scope(santaId, participantId), me.secret))?.role === "pn",
  };
}

export type VoteResult = "ok" | "closed" | "invalid";

/** Désignation de la semaine en cours, modifiable ; `null` la retire. */
export async function castVote(
  santaId: string,
  participantId: string,
  targetId: string | null,
): Promise<VoteResult> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || game.status !== "playing") return "closed";
  const roster = await loadRoster(db, santaId);
  const me = roster.find((r) => r.id === participantId);
  if (!me || !canVote(me)) return "closed";
  if (redemptionLocked(game, me.id)) return "closed";
  const round = game.round + 1;
  if (Date.now() >= roundEnd(game, round)) return "closed";
  if (targetId === null) {
    const { error } = await db
      .from("magic_votes")
      .delete()
      .eq("santa_id", santaId)
      .eq("round", round)
      .eq("voter", participantId);
    if (error) throw new Error(error.message);
    return "ok";
  }
  const target = roster.find((r) => r.id === targetId);
  if (!target || target.id === me.id || !canBeTargeted(target)) return "invalid";
  const { error } = await db
    .from("magic_votes")
    .upsert({ santa_id: santaId, round, voter: participantId, target: targetId });
  if (error) throw new Error(error.message);
  return "ok";
}

export type AtoutInput =
  { kind: "loupe"; targets: [string, string] } | { kind: "fausse_piste"; option: number } | { kind: "alibi" };

export type AtoutResult = "ok" | "closed" | "used" | "invalid" | "taken";

/** Joue l'atout du joueur, une fois dans la partie. */
export async function playAtout(
  santaId: string,
  participantId: string,
  input: AtoutInput,
): Promise<AtoutResult> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || game.status !== "playing") return "closed";
  const round = game.round + 1;
  const roster = await loadRoster(db, santaId);
  const me = roster.find((r) => r.id === participantId);
  if (!me || (me.out && me.role === "gr")) return "closed";
  if (!ATOUTS[me.role].includes(input.kind)) return "invalid";
  if (redemptionLocked(game, me.id)) return "closed";
  // Après le bilan de l'épreuve, une Loupe pas jouée est confiée au vote de tous.
  if (input.kind === "loupe" && game.trial_report_at && game.loupe_vote_count > 0) return "closed";
  const atouts = await loadAtouts(db, santaId);
  if (atouts.some((a) => a.participantId === me.id && currentRole(me, a.round))) return "used";

  let secret: Omit<Atout, "participantId" | "round">;
  if (input.kind === "loupe") {
    const [a, b] = input.targets;
    const valid = (id: string) => roster.some((r) => r.id === id && r.id !== me.id && !r.out);
    if (a === b || !valid(a) || !valid(b)) return "invalid";
    const alibis = new Set(
      atouts
        .filter((x) => x.kind === "alibi" && alibiWeeks(x.round).includes(round))
        .map((x) => x.participantId),
    );
    secret = { kind: "loupe", targets: [a, b], found: loupeResult(roster, [a, b], alibis) };
  } else if (input.kind === "fausse_piste") {
    if (atouts.some((x) => x.kind === "fausse_piste" && x.round === round)) return "taken";
    const clue = fakeOptions(santaId, me.id, round, roster)[input.option];
    if (!clue) return "invalid";
    secret = { kind: "fausse_piste", clue };
  } else {
    secret = { kind: "alibi" };
  }
  const { error } = await db.from("magic_atouts").insert({
    participant_id: me.id,
    santa_id: santaId,
    round,
    secret: encryptSecret(atoutScope(santaId, me.id), secret),
  });
  if (error?.code === "23505") return "used";
  if (error) throw new Error(error.message);
  return "ok";
}

/** Carnet d'enquête : note privée sur un autre joueur ; `null` l'efface. */
export async function setNote(
  santaId: string,
  owner: string,
  target: string,
  mark: NoteMark | null,
): Promise<boolean> {
  if (owner === target) return false;
  const db = getServiceDb();
  const { data: players } = await db
    .from("magic_players")
    .select("participant_id")
    .eq("santa_id", santaId)
    .in("participant_id", [owner, target]);
  if ((players ?? []).length !== 2) return false;
  const { error } = mark
    ? await db.from("magic_notes").upsert({ santa_id: santaId, owner, target, mark })
    : await db.from("magic_notes").delete().eq("owner", owner).eq("target", target);
  if (error) throw new Error(error.message);
  return true;
}

// ---------------------------------------------------------------------------
// Organisation
// ---------------------------------------------------------------------------

export async function magicSummary(santaId: string): Promise<MagicSummary | null> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game) return null;
  const { count } = await db
    .from("magic_players")
    .select("participant_id", { count: "exact", head: true })
    .eq("santa_id", santaId);
  return {
    status: game.status as MagicSummary["status"],
    startsAt: game.starts_at,
    roundDays: game.round_days,
    startMagic: game.start_magic,
    magic: game.magic,
    round: game.round,
    winner: game.winner as Role | null,
    players: count ?? 0,
  };
}

/**
 * Ouvre le jeu : rôles tirés au sort, gazette d'ouverture avec le premier indice. Le mail
 * d'ouverture part ensuite, sauf avec `silent` : le jeu s'ouvre alors en même temps que le
 * tirage, et le mail d'invitation du Secret Santa le présente (`magicInvite`).
 */
export async function createMagic(
  santaId: string,
  options: { startsAt: string; roundDays: number; level: Level; silent?: boolean },
  now = Date.now(),
): Promise<"ok" | "exists" | "players"> {
  const db = getServiceDb();
  const { data: people } = await db
    .from("santa_participants")
    .select("id, first_name, last_name")
    .eq("santa_id", santaId)
    .order("position");
  const list = people ?? [];
  if (list.length < MIN_PLAYERS || list.length > MAX_PLAYERS) return "players";
  const roles = assignRoles(
    list.map((p) => p.id),
    randomInt,
  );
  const magic = startMagic(list.length, options.level);
  const { error } = await db.from("magic_games").insert({
    santa_id: santaId,
    status: new Date(options.startsAt).getTime() <= now ? "playing" : "waiting",
    starts_at: options.startsAt,
    round_days: options.roundDays,
    start_magic: magic,
    magic,
  });
  if (error) return "exists";
  try {
    const { error: playersError } = await db.from("magic_players").insert(
      list.map((p) => ({
        participant_id: p.id,
        santa_id: santaId,
        secret: encryptSecret(scope(santaId, p.id), { role: roles.get(p.id)! }),
      })),
    );
    if (playersError) throw new Error(playersError.message);
    const everyone = list.map((p) => ({
      id: p.id,
      firstName: p.first_name,
      lastName: p.last_name,
      role: roles.get(p.id)!,
      out: false,
    }));
    const opening: Gazette = {
      round: 0,
      before: magic,
      after: magic,
      accusation: 0,
      sabotage: 0,
      unmasked: null,
      missed: null,
      votes: [],
      clue: makeClue(1, everyone, randomInt),
      certs: false,
      winner: null,
      end: null,
    };
    const { error: roundError } = await db.from("magic_rounds").insert({
      santa_id: santaId,
      round: 0,
      data: opening as unknown as Json,
      ...(options.silent ? { mailed_at: new Date(now).toISOString() } : {}),
    });
    if (roundError) throw new Error(roundError.message);
  } catch (error) {
    await db.from("magic_games").delete().eq("santa_id", santaId);
    throw error;
  }
  if (!options.silent) schedule(() => sendPendingMails(santaId));
  return "ok";
}

/** Ce que le mail d'invitation du Secret Santa dit du jeu : début et dernier indice paru. */
export async function magicInvite(santaId: string): Promise<{ startsAt: string; clue: Clue | null } | null> {
  const db = getServiceDb();
  const game = await loadGame(db, santaId);
  if (!game || game.status === "over" || game.status === "revealed") return null;
  const { data } = await db
    .from("magic_rounds")
    .select("data")
    .eq("santa_id", santaId)
    .order("round", { ascending: false })
    .limit(1)
    .maybeSingle();
  const gazette = data?.data as unknown as Gazette | undefined;
  return { startsAt: game.starts_at, clue: gazette?.clue ?? null };
}

/** Fin de partie : rôles et flair de chacun, écrits en clair pour tous. */
export async function revealMagic(santaId: string): Promise<boolean> {
  const db = getServiceDb();
  for (let attempt = 0; attempt < 5; attempt++) {
    const game = await loadGame(db, santaId);
    if (!game || game.status !== "over") return game?.status === "revealed";
    const roster = await loadRoster(db, santaId);
    const history = await resolvedRounds(db, game);
    const hiddenAt = (round: number) =>
      roster.filter((r) => roleAt(r, round) === "gr" && inGameAt(r, round)).map((r) => r.id);
    const flairs = flair(history.map((h) => ({ votes: h.votes, hiddenKrampus: hiddenAt(h.round) })));
    const points = playerPoints(roster, history, sanctionedRounds(game));
    const names = displayNames(roster);
    const rows: RevealRow[] = roster
      .map((r) => {
        const lines = points.get(r.id) ?? [];
        const detail: Partial<Record<PointKind, number>> = {};
        for (const l of lines) detail[l.kind] = (detail[l.kind] ?? 0) + 1;
        return {
          id: r.id,
          name: `${r.firstName} ${r.lastName}`.trim(),
          role: r.role,
          outRound: r.outRound,
          flair: flairs.get(r.id) ?? 0,
          points: pointTotal(lines),
          detail,
          lines: lines.map((l) => ({
            kind: l.kind,
            round: l.round,
            points: l.points,
            target: l.target ? (names.get(l.target) ?? null) : null,
          })),
        };
      })
      .sort((a, b) => b.points - a.points || b.flair - a.flair || a.name.localeCompare(b.name, "fr"));
    // Le Miracle : la Magie s'était éteinte alors que des bougies brûlaient encore.
    const { data: last } = await db
      .from("magic_rounds")
      .select("data")
      .eq("santa_id", santaId)
      .eq("round", game.round)
      .maybeSingle();
    const lastGazette = last?.data as unknown as Gazette | undefined;
    const suspended = lastGazette?.end === "suspended";
    const lit = suspended ? flameStats(await loadFlames(db, santaId), 0).lit : 0;
    // Coup de blizzard : les bougies remboursent d'abord la dette.
    const debt = suspended ? (lastGazette?.debt ?? 0) : 0;
    const relit = miracleMagic(Math.max(1, lit + debt), game.start_magic);
    const miracle: Gazette | null = suspended
      ? {
          round: game.round + 1,
          before: game.magic,
          after: relit,
          accusation: 0,
          sabotage: 0,
          unmasked: null,
          missed: null,
          votes: [],
          clue: null,
          certs: false,
          flames: { lit, blown: 0 },
          ...(debt < 0 ? { debt } : {}),
          winner: "pn",
          end: "miracle",
        }
      : null;
    const committed = await commit(db, game, {
      game: {
        status: "revealed",
        reveal: rows as unknown as Json,
        ...(miracle ? { magic: relit, winner: "pn" } : {}),
      },
      ...(miracle ? { round: { round: miracle.round, data: miracle as unknown as Json } } : {}),
    });
    if (committed) {
      // Le Miracle est raconté dans le mail de révélation : pas de gazette à part.
      if (miracle) {
        await db
          .from("magic_rounds")
          .update({ mailed_at: new Date().toISOString() })
          .eq("santa_id", santaId)
          .eq("round", miracle.round);
      }
      schedule(() => sendPendingMails(santaId));
      return true;
    }
  }
  return false;
}
