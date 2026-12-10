"use client";

import { HandHeart } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { formatMoment } from "@/lib/magic/texts";
import type { MagicView } from "@/lib/magic/types";
import { redemptionMagic } from "@/server/actions/magic";
import { Panel, soft } from "./Extras";

// Main tendue : une offre faite à un seul joueur. Un clic, sans retour. Textes réglés en base.

const NETWORK = "Pas enregistré. Vérifiez la connexion.";

const box =
  "m-0 rounded-2xl border border-[var(--mg-line)] bg-white/[0.04] px-4 py-3 text-[16px] leading-normal";

export function RedemptionPanel({
  view,
  token,
  refresh,
}: {
  view: MagicView;
  token: string;
  refresh: () => Promise<void>;
}) {
  const [pending, startTransition] = useTransition();
  const r = view.redemption;
  if (!r) return null;

  const answer = (choice: "yes" | "no") =>
    startTransition(async () => {
      try {
        const result = await redemptionMagic(token, choice);
        if (!result.ok) toast(result.error.message, { duration: 5000 });
      } catch {
        toast(NETWORK, { duration: 5000 });
      }
      await refresh();
    });

  return (
    <Panel title="Une main tendue" icon={<HandHeart aria-hidden="true" size={26} strokeWidth={1.7} />}>
      {r.state === "offer" ? (
        <>
          <p className={box}>{r.question}</p>
          <div className="flex flex-wrap gap-2.5">
            <button type="button" className="mg-btn" disabled={pending} onClick={() => answer("yes")}>
              {r.yes}
            </button>
            <button type="button" className="mg-btn-ghost" disabled={pending} onClick={() => answer("no")}>
              {r.no}
            </button>
          </div>
          <p className={soft}>Un seul choix, sans retour. Réponse avant le {formatMoment(r.until)}.</p>
        </>
      ) : (
        <p className={box}>{r.outcome}</p>
      )}
    </Panel>
  );
}
