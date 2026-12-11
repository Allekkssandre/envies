"use client";

import { Volume2, VolumeX } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ROLE_LABEL } from "@/lib/magic/texts";
import type { Gazette, MagicView } from "@/lib/magic/types";
import { Score } from "./film/score";
import { ElfShape, KrampusShape, LanternShape, Mask, SantaShape } from "./film/Silhouettes";
import { CUE, SCENES, maskTimes, sceneAt, voteTimes, type SceneKey } from "./film/timeline";

/**
 * Le film de la révélation : la rébellion de Noël résout la dernière manche. Image et musique
 * suivent le même découpage (film/timeline.ts). Les données viennent de la partie : votes réels,
 * masques tombés, Magie, camp vainqueur, Krampus, podium.
 */

const list = (names: readonly string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}` : (names[0] ?? "");

/** Les lettres arrachées à la veste d'un Krampus. */
const LETTERS = ["H", "O"] as const;
const hasLetters = (name: string) => LETTERS.every((l) => name.toLowerCase().includes(l.toLowerCase()));

function finalGazettes(gazettes: readonly Gazette[]) {
  const sorted = [...gazettes].sort((a, b) => b.round - a.round);
  const miracle = sorted[0]?.end === "miracle" ? sorted[0] : null;
  const last = miracle ? sorted[1] : sorted[0];
  return { last: last ?? null, miracle };
}

const delay = (seconds: number): CSSProperties => ({ animationDelay: `${Math.max(0, seconds).toFixed(2)}s` });

const FLAKES = Array.from({ length: 90 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 1.5 + ((i * 7) % 5),
  delay: -((i * 13) % 17),
  duration: 7 + ((i * 11) % 8),
  drift: ((i * 29) % 40) - 20,
}));

function Snow({ storm }: { storm: boolean }) {
  return (
    <div className="mg-film-snow" data-storm={storm ? "" : undefined} aria-hidden="true">
      {FLAKES.map((f, i) => (
        <span
          key={i}
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              animationDelay: `${f.delay}s`,
              animationDuration: `${storm ? f.duration / 3.5 : f.duration}s`,
              "--drift": `${storm ? f.drift * 9 : f.drift}px`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  );
}

function Fabric({ big }: { big?: boolean }) {
  return (
    <div className="mg-film-fabric" data-big={big ? "" : undefined}>
      {LETTERS.map((l) => (
        <span key={l}>{l}</span>
      ))}
    </div>
  );
}

type Data = ReturnType<typeof useFilmData>;

function useFilmData(view: MagicView) {
  return useMemo(() => {
    const { last, miracle } = finalGazettes(view.gazettes);
    const votes = last?.votes ?? [];
    const counts = new Map<string, number>();
    for (const v of votes) counts.set(v.target, (counts.get(v.target) ?? 0) + 1);
    const suspects = [...counts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
      .slice(0, 8);
    const masks = [last?.unmasked, last?.unmasked2].filter((u): u is NonNullable<typeof u> => Boolean(u));
    const rows = view.reveal ?? [];
    return {
      last,
      miracle,
      votes,
      suspects,
      masks,
      voteAt: voteTimes(votes.length),
      maskAt: maskTimes(masks.length),
      krampus: view.backstage?.krampus ?? [],
      recruits: view.backstage?.recruits ?? [],
      returned: view.backstage?.returned ?? [],
      podium: rows.filter((r) => typeof r.points === "number").slice(0, 3),
      winner: view.winner,
      magicBefore: last?.before ?? view.magic,
      magicAfter: miracle?.after ?? last?.after ?? view.magic,
    };
  }, [view]);
}

function Counter({ from, to, seconds, wait }: { from: number; to: number; seconds: number; wait: number }) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    const start = performance.now() + wait * 1000;
    let frame = 0;
    const tick = (now: number) => {
      const k = Math.min(1, Math.max(0, (now - start) / (seconds * 1000)));
      setValue(Math.round(from + (to - from) * k));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to, seconds, wait]);
  return <span className="mg-film-count">{value}</span>;
}

function Scene({ k, d }: { k: SceneKey; d: Data }): ReactNode {
  switch (k) {
    case "open":
      return (
        <div className="mg-film-scene" data-scene="open">
          <div className="mg-film-moon" />
          <div className="mg-film-krampus-wrap">
            <KrampusShape className="mg-film-krampus" />
            <ElfShape className="mg-film-elf" />
            <div className="mg-film-tear" style={delay(CUE.rip)} />
          </div>
          <div className="mg-film-flash" style={delay(CUE.rip)} />
          <div className="mg-film-fly" style={delay(CUE.rip)}>
            <Fabric big />
          </div>
        </div>
      );
    case "title":
      return (
        <div className="mg-film-scene mg-film-center" data-scene="title">
          <p className="mg-film-kicker">La rébellion de Noël</p>
          <h2 className="mg-film-title">
            La Magie <em>de</em> Noël
          </h2>
          <p className="mg-film-line" style={delay(1.6)}>
            Le dernier round
          </p>
        </div>
      );
    case "council": {
      const base = CUE.council;
      return (
        <div className="mg-film-scene" data-scene="council">
          <div className="mg-film-hearth" />
          <div className="mg-film-board">
            <div className="mg-film-pin">
              <Fabric />
              <p className="mg-film-question" style={delay(2)}>
                HO… ou OH ?
              </p>
            </div>
            <ul className="mg-film-suspects">
              {d.suspects.map(([name, total], i) => {
                const mine = d.votes
                  .map((v, j) => ({ v, at: d.voteAt[j]! }))
                  .filter((x) => x.v.target === name);
                return (
                  <li key={name} style={delay(3 + i * 0.35)} data-letters={hasLetters(name) ? "" : undefined}>
                    <span className="mg-film-suspect-name">{name}</span>
                    <span className="mg-film-tokens">
                      {mine.map((x, j) => (
                        <i key={j} style={delay(x.at - base)} />
                      ))}
                    </span>
                    <span className="sr-only">{`${total} voix`}</span>
                  </li>
                );
              })}
            </ul>
          </div>
          <div className="mg-film-table">
            {[0, 1, 2, 3, 4].map((i) => (
              <SantaShape key={i} className="mg-film-santa" flip={i > 2} />
            ))}
          </div>
          <p className="mg-film-caption" style={delay(1)}>
            Les Pères Noël se réunissent une dernière fois.
          </p>
        </div>
      );
    }
    case "battle": {
      const top = d.suspects.slice(0, 2);
      return (
        <div className="mg-film-scene" data-scene="battle">
          <div className="mg-film-globe" />
          <div className="mg-film-front">
            <div className="mg-film-lanterns">
              {Array.from({ length: 9 }, (_, i) => (
                <LanternShape key={i} className="mg-film-lantern" />
              ))}
            </div>
            <div className="mg-film-horde">
              {Array.from({ length: 5 }, (_, i) => (
                <KrampusShape key={i} className="mg-film-shadow" />
              ))}
            </div>
          </div>
          <div className="mg-film-names">
            {top.map(([name]) => (
              <span key={name} className="mg-film-burn">
                {name}
              </span>
            ))}
          </div>
          <p className="mg-film-caption" style={delay(1)}>
            La rébellion de Noël sort dans la tempête.
          </p>
        </div>
      );
    }
    case "silence":
      return <div className="mg-film-scene" data-scene="silence" />;
    case "verdict":
      return (
        <div className="mg-film-scene mg-film-center" data-scene="verdict">
          <div className="mg-film-spot" />
          {d.masks.length ? (
            <div className="mg-film-masks">
              {d.masks.map((m, i) => (
                <div key={m.name} className="mg-film-mask" style={delay(d.maskAt[i]! - CUE.verdict - 2.5)}>
                  <div
                    className="mg-film-mask-reveal"
                    data-role={m.role}
                    style={delay(d.maskAt[i]! - CUE.verdict)}
                  >
                    <span className="mg-film-mask-name">{m.name}</span>
                    <span className="mg-film-mask-role">{ROLE_LABEL[m.role]}</span>
                  </div>
                  <div className="mg-film-mask-break" style={delay(d.maskAt[i]! - CUE.verdict)}>
                    <Mask side="left" />
                    <Mask side="right" />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="mg-film-line mg-film-big" style={delay(2)}>
              Aucun masque ne tombe.
            </p>
          )}
        </div>
      );
    case "dawn":
      return (
        <div className="mg-film-scene mg-film-center" data-scene="dawn" data-winner={d.winner ?? "none"}>
          <div className="mg-film-sun" />
          <p className="mg-film-kicker" style={delay(0.5)}>
            La Magie de Noël
          </p>
          <Counter from={d.magicBefore} to={d.magicAfter} seconds={3} wait={1} />
          <p className="mg-film-line mg-film-big" style={delay(4.5)}>
            {d.winner === "gr"
              ? "La nuit ne finira pas."
              : d.winner === "pn"
                ? "La Magie de Noël est sauvée."
                : "La partie s'achève."}
          </p>
          {d.winner ? (
            <p className="mg-film-line" style={delay(6.5)}>
              {d.winner === "gr" ? "Victoire des Krampus." : "Victoire des Pères Noël."}
            </p>
          ) : null}
        </div>
      );
    case "epilogue":
      return (
        <div className="mg-film-scene mg-film-center" data-scene="epilogue">
          <p className="mg-film-kicker">Les Krampus étaient</p>
          <p className="mg-film-line mg-film-big" style={delay(0.8)}>
            {list(d.krampus)}
          </p>
          {d.recruits.length ? (
            <p className="mg-film-line" style={delay(3)}>
              {`Recruté${d.recruits.length > 1 ? "s" : ""} pendant la Nuit des Krampus : ${list(d.recruits)}.`}
            </p>
          ) : null}
          {d.returned.length ? (
            <p className="mg-film-line" style={delay(5)}>
              {`Revenu${d.returned.length > 1 ? "s" : ""} parmi les Pères Noël : ${list(d.returned)}.`}
            </p>
          ) : null}
        </div>
      );
    case "podium":
      return (
        <div className="mg-film-scene mg-film-center" data-scene="podium">
          <p className="mg-film-kicker">Le podium</p>
          <ol className="mg-film-podium">
            {d.podium.map((r, i) => (
              <li key={r.name} className="mg-film-line" style={delay(0.6 + (d.podium.length - 1 - i) * 1.8)}>
                <span className="mg-film-rank">{i + 1}</span>
                <span>{r.name}</span>
                <span className="mg-film-points">{r.points} pts</span>
              </li>
            ))}
          </ol>
        </div>
      );
    case "end":
      return (
        <div className="mg-film-scene mg-film-center" data-scene="end">
          <h2 className="mg-film-title">Joyeux Noël</h2>
        </div>
      );
  }
}

export function RevealFilm({ view, onClose }: { view: MagicView; onClose: () => void }) {
  const d = useFilmData(view);
  const [scene, setScene] = useState<number | null>(null);
  const [sound, setSound] = useState(true);
  const score = useRef<Score | null>(null);
  const skipRef = useRef<HTMLButtonElement>(null);

  const start = useCallback(() => {
    let audio: Score | null = null;
    if (sound) {
      try {
        audio = new Score();
        audio.play({ votes: d.voteAt, masks: d.maskAt, outcome: d.winner });
      } catch {
        audio = null;
      }
    }
    score.current = audio;
    const t0 = performance.now();
    setScene(0);
    let frame = 0;
    let current = 0;
    const tick = () => {
      const t = audio ? audio.now : (performance.now() - t0) / 1000;
      const next = sceneAt(t);
      if (next !== current) {
        current = next;
        setScene(next);
      }
      if (next < SCENES.length - 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [sound, d]);

  const close = useCallback(() => {
    score.current?.stop();
    score.current = null;
    onClose();
  }, [onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    skipRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      score.current?.stop();
    };
  }, [close]);

  const toggleSound = () => {
    const next = !sound;
    setSound(next);
    score.current?.setVolume(next ? 0.9 : 0);
  };

  const key = scene === null ? null : SCENES[scene]!.key;
  const storm = key === "open" || key === "battle";
  return (
    <div
      className="mg-film"
      data-scene={key ?? "intro"}
      role="dialog"
      aria-modal="true"
      aria-label="Le film de la révélation"
    >
      <div className="mg-film-bg" aria-hidden="true" />
      {key !== "silence" && key !== "verdict" ? <Snow storm={storm} /> : null}
      <div className="mg-film-stage" aria-live="polite">
        {key ? (
          <div key={key} className="mg-film-cut">
            <Scene k={key} d={d} />
            {key === "end" ? (
              <button type="button" className="mg-btn mg-film-cta" onClick={close}>
                Voir les rôles et les coulisses
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mg-film-scene mg-film-center">
            <p className="mg-film-kicker">{view.title}</p>
            <h2 className="mg-film-title">
              La Magie <em>de</em> Noël
            </h2>
            <p className="mg-film-line" style={delay(0.4)}>
              Le résultat est arrivé. Montez le son.
            </p>
            <button type="button" className="mg-btn mg-film-cta" onClick={start}>
              Lancer le film
            </button>
          </div>
        )}
      </div>
      <div className="mg-film-controls">
        <button
          type="button"
          className="mg-film-skip"
          onClick={toggleSound}
          aria-label={sound ? "Couper le son" : "Activer le son"}
        >
          {sound ? <Volume2 size={18} aria-hidden="true" /> : <VolumeX size={18} aria-hidden="true" />}
        </button>
        <button ref={skipRef} type="button" className="mg-film-skip" onClick={close}>
          {key === "end" ? "Fermer" : "Passer le film"}
        </button>
      </div>
      <div className="mg-film-bars" aria-hidden="true" />
    </div>
  );
}
