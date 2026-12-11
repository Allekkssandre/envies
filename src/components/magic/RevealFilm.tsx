"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ROLE_LABEL } from "@/lib/magic/texts";
import type { Gazette, MagicView } from "@/lib/magic/types";

/**
 * Le film de la révélation : une suite de plans courts, joués dans l'ordre, qui dévoilent le
 * dernier blizzard, la Magie, le camp vainqueur, les Krampus et le podium. Sans son.
 */

type Shot = { key: string; ms: number; tone: "night" | "storm" | "gold" | "dark"; body: ReactNode };

const list = (names: readonly string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(", ")} et ${names[names.length - 1]}` : (names[0] ?? "");

/** Le numéro du dernier blizzard (pas la gazette du Miracle, qui vient après). */
function finalGazettes(gazettes: readonly Gazette[]) {
  const sorted = [...gazettes].sort((a, b) => b.round - a.round);
  const miracle = sorted[0]?.end === "miracle" ? sorted[0] : null;
  const last = miracle ? sorted[1] : sorted[0];
  return { last: last ?? null, miracle };
}

function Counter({ from, to, ms }: { from: number; to: number; ms: number }) {
  const [value, setValue] = useState(from);
  useEffect(() => {
    const start = performance.now();
    let frame = 0;
    const tick = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      setValue(Math.round(from + (to - from) * k));
      if (k < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [from, to, ms]);
  return <span className="mg-film-count">{value}</span>;
}

function Line({ children, delay = 0, big = false }: { children: ReactNode; delay?: number; big?: boolean }) {
  return (
    <p className={big ? "mg-film-line mg-film-big" : "mg-film-line"} style={{ animationDelay: `${delay}ms` }}>
      {children}
    </p>
  );
}

function Unmask({ name, role, delay }: { name: string; role: "pn" | "gr"; delay: number }) {
  return (
    <div className="mg-film-card" data-role={role} style={{ animationDelay: `${delay}ms` }}>
      <span className="mg-film-card-name">{name}</span>
      <span className="mg-film-card-role" style={{ animationDelay: `${delay + 1600}ms` }}>
        {ROLE_LABEL[role]}
      </span>
    </div>
  );
}

function buildShots(view: MagicView): Shot[] {
  const { last, miracle } = finalGazettes(view.gazettes);
  const rows = view.reveal ?? [];
  const krampus = view.backstage?.krampus ?? [];
  const recruits = view.backstage?.recruits ?? [];
  const returned = view.backstage?.returned ?? [];
  const unmasked = [last?.unmasked, last?.unmasked2].filter((u): u is NonNullable<typeof u> => Boolean(u));
  const podium = rows.filter((r) => typeof r.points === "number").slice(0, 3);
  const shots: Shot[] = [
    {
      key: "title",
      ms: 5000,
      tone: "night",
      body: (
        <>
          <p className="mg-film-kicker">Les lutins présentent</p>
          <h2 className="mg-film-title">
            La Magie <em>de</em> Noël
          </h2>
          <Line delay={1800}>Le dernier chapitre</Line>
        </>
      ),
    },
    {
      key: "story",
      ms: 6500,
      tone: "night",
      body: (
        <>
          <Line>{`Cinq semaines, ${rows.length || "douze"} joueurs.`}</Line>
          <Line delay={1600}>Des soupçons, des bougies, des fausses pistes.</Line>
          <Line delay={3400}>Et des Krampus cachés parmi nous.</Line>
        </>
      ),
    },
    {
      key: "storm",
      ms: 5000,
      tone: "storm",
      body: (
        <>
          <Line big>Cette nuit, le blizzard s&apos;est levé.</Line>
          <Line delay={2000}>Les lutins ont compté les voix.</Line>
        </>
      ),
    },
  ];
  shots.push({
    key: "unmask",
    ms: unmasked.length ? 4000 + unmasked.length * 3200 : 5000,
    tone: "storm",
    body: unmasked.length ? (
      <>
        <Line>{unmasked.length > 1 ? "Deux masques sont tombés." : "Un masque est tombé."}</Line>
        <div className="mg-film-cards">
          {unmasked.map((u, i) => (
            <Unmask key={u.name} name={u.name} role={u.role} delay={1400 + i * 3200} />
          ))}
        </div>
      </>
    ) : (
      <>
        <Line big>Personne n&apos;a été démasqué.</Line>
        <Line delay={1800}>Les Krampus ont traversé le blizzard.</Line>
      </>
    ),
  });
  if (last) {
    shots.push({
      key: "magic",
      ms: 6000,
      tone: "night",
      body: (
        <>
          <p className="mg-film-kicker">La Magie de Noël</p>
          <Counter from={last.before} to={last.after} ms={3200} />
          {miracle ? (
            <Line delay={3400}>Elle s&apos;est éteinte. Mais des bougies brûlaient encore.</Line>
          ) : null}
        </>
      ),
    });
  }
  if (miracle) {
    shots.push({
      key: "miracle",
      ms: 6000,
      tone: "gold",
      body: (
        <>
          <p className="mg-film-kicker">Le Miracle de Noël</p>
          <Counter from={Math.max(0, last?.after ?? 0)} to={miracle.after} ms={3000} />
          <Line delay={3200}>{`${miracle.flames?.lit ?? 0} bougies ont rallumé la Magie.`}</Line>
        </>
      ),
    });
  }
  shots.push({
    key: "verdict",
    ms: 7000,
    tone: view.winner === "gr" ? "dark" : "gold",
    body:
      view.winner === "pn" ? (
        <>
          <Line big>La Magie de Noël est sauvée.</Line>
          <Line delay={2200}>Victoire des Pères Noël.</Line>
        </>
      ) : view.winner === "gr" ? (
        <>
          <Line big>La Magie de Noël s&apos;est éteinte.</Line>
          <Line delay={2200}>Victoire des Krampus.</Line>
        </>
      ) : (
        <Line big>La partie s&apos;achève.</Line>
      ),
  });
  if (krampus.length || recruits.length) {
    shots.push({
      key: "krampus",
      ms: 8000,
      tone: "dark",
      body: (
        <>
          <p className="mg-film-kicker">Les Krampus étaient</p>
          <Line big>{list(krampus)}</Line>
          {recruits.length ? (
            <Line delay={2400}>{`Pendant la Nuit des Krampus, ${list(recruits)} ${recruits.length > 1 ? "les ont rejoints" : "les a rejoints"}.`}</Line>
          ) : null}
          {returned.length ? (
            <Line delay={4400}>{`${list(returned)} ${returned.length > 1 ? "sont revenus" : "est revenu"} parmi les Pères Noël.`}</Line>
          ) : null}
        </>
      ),
    });
  }
  if (podium.length) {
    shots.push({
      key: "podium",
      ms: 8000,
      tone: "gold",
      body: (
        <>
          <p className="mg-film-kicker">Le podium</p>
          <ol className="mg-film-podium">
            {podium
              .map((r, i) => ({ r, i }))
              .reverse()
              .map(({ r, i }, k) => (
                <li key={r.name} className="mg-film-line" style={{ animationDelay: `${600 + k * 1600}ms` }}>
                  <span className="mg-film-rank">{i + 1}</span>
                  <span>{r.name}</span>
                  <span className="mg-film-points">{r.points} pts</span>
                </li>
              ))}
          </ol>
        </>
      ),
    });
  }
  shots.push({
    key: "end",
    ms: 0,
    tone: "gold",
    body: (
      <>
        <h2 className="mg-film-title">Joyeux Noël</h2>
        <Line delay={1200}>Merci d&apos;avoir joué.</Line>
      </>
    ),
  });
  return shots;
}

const FLAKES = Array.from({ length: 70 }, (_, i) => ({
  left: (i * 37) % 100,
  size: 2 + ((i * 7) % 5),
  delay: -((i * 13) % 17),
  duration: 9 + ((i * 11) % 9),
  drift: ((i * 29) % 40) - 20,
}));

export function RevealFilm({ view, onClose }: { view: MagicView; onClose: () => void }) {
  const shots = useMemo(() => buildShots(view), [view]);
  const [index, setIndex] = useState<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const shot = index === null ? null : shots[index];

  useEffect(() => {
    if (!shot || !shot.ms) return;
    const timer = window.setTimeout(() => setIndex((i) => (i === null ? i : i + 1)), shot.ms);
    return () => window.clearTimeout(timer);
  }, [shot]);

  const onKey = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    },
    [onClose],
  );
  useEffect(() => {
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [onKey]);

  const tone = shot?.tone ?? "night";
  const storm = tone === "storm";
  return (
    <div className="mg-film" data-tone={tone} role="dialog" aria-modal="true" aria-label="Le film de la révélation">
      <div className="mg-film-bg" aria-hidden="true" />
      <div className="mg-film-snow" data-storm={storm ? "" : undefined} aria-hidden="true">
        {FLAKES.map((f, i) => (
          <span
            key={i}
            style={{
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              animationDelay: `${f.delay}s`,
              animationDuration: `${storm ? f.duration / 3 : f.duration}s`,
              ["--drift" as string]: `${storm ? f.drift * 4 : f.drift}px`,
            }}
          />
        ))}
      </div>
      <div className="mg-film-stage" aria-live="polite">
        {shot ? (
          <div key={shot.key} className="mg-film-shot">
            {shot.body}
            {!shot.ms ? (
              <button type="button" className="mg-btn mg-film-cta" onClick={onClose}>
                Voir les rôles et les coulisses
              </button>
            ) : null}
          </div>
        ) : (
          <div className="mg-film-shot">
            <p className="mg-film-kicker">{view.title}</p>
            <h2 className="mg-film-title">
              La Magie <em>de</em> Noël
            </h2>
            <Line delay={600}>Le résultat est arrivé.</Line>
            <button type="button" className="mg-btn mg-film-cta" onClick={() => setIndex(0)}>
              Lancer le film
            </button>
          </div>
        )}
      </div>
      <button ref={closeRef} type="button" className="mg-film-skip" onClick={onClose}>
        {shot && !shot.ms ? "Fermer" : "Passer le film"}
      </button>
      {shot ? (
        <div className="mg-film-progress" aria-hidden="true">
          {shots.map((s, i) => (
            <span key={s.key} data-done={index !== null && i <= index ? "" : undefined} />
          ))}
        </div>
      ) : null}
    </div>
  );
}
