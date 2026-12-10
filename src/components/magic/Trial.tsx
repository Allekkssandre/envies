"use client";

import { Snowflake } from "lucide-react";
import { useEffect, useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { TRIAL_LENGTH, TRIAL_PADS } from "@/lib/magic/trial";
import {
  TRIAL_TEXT,
  snuffedCountText,
  trialClueText,
  trialLoupeText,
  trialUntilText,
} from "@/lib/magic/texts";
import type { MagicView } from "@/lib/magic/types";
import { finishTrialMagic, startTrialMagic, trialLoupeMagic } from "@/server/actions/magic";
import { Panel, soft } from "./Extras";

// Coup de blizzard : l'épreuve des flocons. Les flocons s'allument un à un, la suite s'allonge
// à chaque tour ; le joueur la reproduit. Une seule tentative, vérifiée par le serveur.

const NETWORK = "Pas enregistré. Vérifiez la connexion.";
const START_MS = 700;
const ON_MS = 560;
const OFF_MS = 260;
const TAP_MS = 180;

// Une teinte par flocon, pour les reconnaître sans les compter.
const PAD_COLORS = ["#8FD3EC", "#E8C170", "#E89AA6", "#9FD3A8"] as const;

type Phase =
  | { kind: "idle" }
  | { kind: "watch"; level: number; lit: number | null }
  | { kind: "play"; level: number; input: number[] }
  | { kind: "sending" };

const box =
  "m-0 rounded-2xl border border-[var(--mg-line)] bg-white/[0.04] px-4 py-3 text-[16px] leading-normal";

export function TrialPanel({
  view,
  token,
  refresh,
}: {
  view: MagicView;
  token: string;
  refresh: () => Promise<void>;
}) {
  const [phase, setPhase] = useState<Phase>({ kind: "idle" });
  const [pressed, setPressed] = useState<number | null>(null);
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useState<string[]>([]);
  const sequence = useRef<number[]>([]);
  const timers = useRef<number[]>([]);

  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), []);

  const trial = view.trial;
  if (!trial) return null;

  const later = (ms: number, run: () => void) => {
    timers.current.push(window.setTimeout(run, ms));
  };

  const show = (level: number) => {
    setPhase({ kind: "watch", level, lit: null });
    for (let i = 0; i < level; i++) {
      const at = START_MS + i * (ON_MS + OFF_MS);
      later(at, () => setPhase({ kind: "watch", level, lit: sequence.current[i]! }));
      later(at + ON_MS, () => setPhase({ kind: "watch", level, lit: null }));
    }
    later(START_MS + level * (ON_MS + OFF_MS), () => setPhase({ kind: "play", level, input: [] }));
  };

  const start = () =>
    startTransition(async () => {
      try {
        const result = await startTrialMagic(token);
        if (!result.ok) {
          toast(result.error.message, { duration: 5000 });
          await refresh();
          return;
        }
        sequence.current = result.data.sequence;
        show(1);
      } catch {
        toast(NETWORK, { duration: 5000 });
      }
    });

  const finish = (input: number[]) => {
    setPhase({ kind: "sending" });
    startTransition(async () => {
      try {
        const result = await finishTrialMagic(token, input);
        if (!result.ok) toast(result.error.message, { duration: 5000 });
      } catch {
        toast(NETWORK, { duration: 5000 });
      }
      setPhase({ kind: "idle" });
      await refresh();
    });
  };

  const tap = (pad: number) => {
    if (phase.kind !== "play") return;
    setPressed(pad);
    later(TAP_MS, () => setPressed(null));
    const input = [...phase.input, pad];
    if (sequence.current[input.length - 1] !== pad) return finish(input);
    if (input.length < phase.level) return setPhase({ kind: "play", level: phase.level, input });
    if (phase.level === TRIAL_LENGTH) return finish(input);
    show(phase.level + 1);
  };

  const playLoupe = (targets: [string, string]) =>
    startTransition(async () => {
      try {
        const result = await trialLoupeMagic(token, targets);
        if (!result.ok) toast(result.error.message, { duration: 5000 });
      } catch {
        toast(NETWORK, { duration: 5000 });
      }
      setPicked([]);
      await refresh();
    });

  const playing = phase.kind !== "idle";
  const status =
    phase.kind === "watch"
      ? `${TRIAL_TEXT.watch} Tour ${phase.level} sur ${TRIAL_LENGTH}.`
      : phase.kind === "play"
        ? `${TRIAL_TEXT.play} Tour ${phase.level} sur ${TRIAL_LENGTH}.`
        : phase.kind === "sending"
          ? "Les lutins vérifient…"
          : "";

  let body: React.ReactNode = null;
  if (playing) {
    body = (
      <div className="flex flex-col items-center gap-4">
        <p className="m-0 text-[16px] font-semibold" aria-live="polite">
          {status}
        </p>
        <div className="grid grid-cols-2 gap-3" role="group" aria-label="Flocons">
          {Array.from({ length: TRIAL_PADS }, (_, pad) => {
            const lit = (phase.kind === "watch" && phase.lit === pad) || pressed === pad;
            const color = PAD_COLORS[pad]!;
            return (
              <button
                key={pad}
                type="button"
                aria-label={`Flocon ${pad + 1}`}
                disabled={phase.kind !== "play"}
                onClick={() => tap(pad)}
                className="flex h-24 w-24 items-center justify-center rounded-3xl border-2 transition-[background-color,box-shadow,transform] duration-100 sm:h-28 sm:w-28"
                style={{
                  borderColor: color,
                  backgroundColor: lit ? color : "rgba(255,255,255,0.04)",
                  boxShadow: lit ? `0 0 28px ${color}` : "none",
                  transform: lit ? "scale(1.06)" : "none",
                  color: lit ? "#0E1626" : color,
                  cursor: phase.kind === "play" ? "pointer" : "default",
                }}
              >
                <Snowflake aria-hidden="true" size={40} strokeWidth={1.6} />
              </button>
            );
          })}
        </div>
        <p className={soft}>{TRIAL_TEXT.warn}</p>
      </div>
    );
  } else if (trial.state === "ready") {
    body = (
      <>
        <p className={box}>{TRIAL_TEXT.intro}</p>
        <p className={soft}>{view.me.role === "gr" ? TRIAL_TEXT.rewardGr : TRIAL_TEXT.rewardPn}</p>
        <p className={soft}>
          {TRIAL_TEXT.stakes} {TRIAL_TEXT.warn}
        </p>
        <div>
          <button type="button" className="mg-btn" disabled={pending} onClick={start}>
            Commencer l&apos;épreuve
          </button>
        </div>
      </>
    );
  } else if (trial.state === "started") {
    body = <p className={box}>{TRIAL_TEXT.interrupted}</p>;
  } else if (trial.state === "lost") {
    body = <p className={box}>{TRIAL_TEXT.lost}</p>;
  } else if (trial.state === "won" && trial.loupe) {
    const l = trial.loupe;
    const toggle = (id: string) =>
      setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 2 ? [...p, id] : p));
    const names = picked.map((id) => l.targets.find((t) => t.id === id)?.name ?? "?");
    body = l.done ? (
      <p className={box}>{trialLoupeText(l.done.names[0], l.done.names[1], l.done.found)}</p>
    ) : !l.open ? (
      <p className={box}>{TRIAL_TEXT.loupeToVote}</p>
    ) : (
      <>
        <p className={box}>{TRIAL_TEXT.loupePick}</p>
        <ul
          aria-label="Deux joueurs à examiner"
          className="m-0 grid list-none grid-cols-1 gap-2 p-0 min-[420px]:grid-cols-2 xl:grid-cols-3"
        >
          {l.targets.map((t) => (
            <li key={t.id}>
              <button
                type="button"
                className="mg-suspect w-full"
                aria-pressed={picked.includes(t.id)}
                disabled={pending}
                onClick={() => toggle(t.id)}
              >
                <span className="min-w-0 flex-1 truncate">{t.name}</span>
              </button>
            </li>
          ))}
        </ul>
        {picked.length === 2 ? (
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              className="mg-btn"
              disabled={pending}
              onClick={() => playLoupe([picked[0]!, picked[1]!])}
            >
              Examiner {names[0]} et {names[1]}
            </button>
            <button type="button" className="mg-btn-ghost" onClick={() => setPicked([])}>
              Annuler
            </button>
          </div>
        ) : null}
      </>
    );
  } else if (trial.state === "won" && trial.pact) {
    body = <p className={box}>{trial.pact === "done" ? TRIAL_TEXT.pactDone : TRIAL_TEXT.pactWaiting}</p>;
  } else if (trial.state === "won") {
    body = (
      <p className={box}>
        {trial.clue
          ? trialClueText(trial.clue.names[0], trial.clue.names[1], trial.clue.at)
          : TRIAL_TEXT.noClue}
      </p>
    );
  } else {
    body = <p className={box}>{TRIAL_TEXT.closed}</p>;
  }

  return (
    <Panel title={TRIAL_TEXT.title} icon={<Snowflake aria-hidden="true" size={26} strokeWidth={1.7} />}>
      {body}
      {trial.until && trial.state === "ready" && !playing ? (
        <p className={soft}>{trialUntilText(trial.until)}</p>
      ) : null}
      <p className={soft}>{snuffedCountText(trial.snuffed)}</p>
    </Panel>
  );
}
