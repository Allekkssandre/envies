"use client";

import { Search } from "lucide-react";
import { useState, useTransition } from "react";
import { toast } from "sonner";
import {
  LOUPE_VOTE_TEXT,
  loupeVoteCountText,
  loupeVoteIntro,
  loupeVoteMineText,
  loupeVoteResultText,
  loupeVoteUntilText,
} from "@/lib/magic/texts";
import type { MagicView } from "@/lib/magic/types";
import { loupeVoteMagic } from "@/server/actions/magic";
import { Panel, soft } from "./Extras";

// Loupe collective : une Loupe pas jouée à temps, votée par tous. Deux joueurs, un seul vote,
// sans retour : on choisit, puis on valide.

const NETWORK = "Pas enregistré. Vérifiez la connexion.";

const box =
  "m-0 rounded-2xl border border-[var(--mg-line)] bg-white/[0.04] px-4 py-3 text-[16px] leading-normal";

export function LoupeVotePanel({
  view,
  token,
  refresh,
}: {
  view: MagicView;
  token: string;
  refresh: () => Promise<void>;
}) {
  const [pending, startTransition] = useTransition();
  const [picked, setPicked] = useState<string[]>([]);
  const lv = view.loupeVote;
  if (!lv) return null;

  const toggle = (id: string) =>
    setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : p.length < 2 ? [...p, id] : p));
  const names = picked.map((id) => lv.targets.find((t) => t.id === id)?.name ?? "?");

  const submit = (targets: [string, string]) =>
    startTransition(async () => {
      try {
        const result = await loupeVoteMagic(token, targets);
        if (!result.ok) toast(result.error.message, { duration: 5000 });
      } catch {
        toast(NETWORK, { duration: 5000 });
      }
      setPicked([]);
      await refresh();
    });

  let body: React.ReactNode;
  if (lv.result) {
    body = (
      <>
        <p className={box}>{loupeVoteResultText(lv.result.names, lv.result.found)}</p>
        {lv.result.names.length > 2 ? <p className={soft}>{LOUPE_VOTE_TEXT.tie}</p> : null}
      </>
    );
  } else if (lv.closed) {
    body = <p className={box}>{LOUPE_VOTE_TEXT.closing}</p>;
  } else if (lv.mine) {
    body = <p className={box}>{loupeVoteMineText(lv.mine[0], lv.mine[1])}</p>;
  } else if (lv.open) {
    body = (
      <>
        <p className={box}>
          {loupeVoteIntro(lv.count)} {LOUPE_VOTE_TEXT.pick}
        </p>
        <ul
          aria-label="Deux joueurs à examiner"
          className="m-0 grid list-none grid-cols-1 gap-2 p-0 min-[420px]:grid-cols-2 xl:grid-cols-3"
        >
          {lv.targets.map((t) => (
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
        <p className={soft}>
          {LOUPE_VOTE_TEXT.final} {LOUPE_VOTE_TEXT.alibi}
        </p>
        {picked.length === 2 ? (
          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              className="mg-btn"
              disabled={pending}
              onClick={() => submit([picked[0]!, picked[1]!])}
            >
              Valider : {names[0]} et {names[1]}
            </button>
            <button type="button" className="mg-btn-ghost" onClick={() => setPicked([])}>
              Annuler
            </button>
          </div>
        ) : null}
      </>
    );
  } else {
    body = <p className={box}>{lv.canVote ? LOUPE_VOTE_TEXT.closing : LOUPE_VOTE_TEXT.watch}</p>;
  }

  return (
    <Panel title={LOUPE_VOTE_TEXT.title} icon={<Search aria-hidden="true" size={26} strokeWidth={1.7} />}>
      {body}
      {!lv.result && !lv.closed ? (
        <p className={soft}>
          {loupeVoteCountText(lv.votes, lv.total)} {lv.until ? loupeVoteUntilText(lv.until) : null}
        </p>
      ) : null}
    </Panel>
  );
}
