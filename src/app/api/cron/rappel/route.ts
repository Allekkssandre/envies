import { timingSafeEqual } from "node:crypto";
import { siteUrl } from "@/lib/siteUrl";
import { sendReminder } from "@/server/magic/game";
import { reminderMail } from "@/server/magic/mail";

// Rappel « dernière ligne droite » avant la clôture de la semaine, à tous les participants du
// Secret Santa, avec leur lien personnel (neuf pour les participants marqués `renew_link`).
// Programmé par Vercel Cron, une seule date. Vercel envoie `Authorization: Bearer ${CRON_SECRET}`.
// `?preview=1` montre le mail sans rien envoyer ni renouveler.

export const maxDuration = 60;

// Le seul Secret Santa visé (jamais le jeu « Test »).
const SANTA_ID = "8dfcf45a-2025-4b73-a37d-9c73e1b648ec";
// Fenêtre d'envoi : une seule date (UTC), pour que la tâche ne reparte pas une autre fois.
const WINDOW = "2026-12-06";

function authorized(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("preview") === "1") {
    const base = `${siteUrl()}/lutins/moi/apercu`;
    const mail = reminderMail("apercu@exemple.fr", "Lutin", {
      title: "Secret Santa",
      url: `${base}/jeu`,
      round: 4,
      deadline: "dimanche 6 décembre à 21:25",
      ...(url.searchParams.get("renew") === "1" ? { renewed: { tirageUrl: base } } : {}),
    });
    return new Response(mail.html, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const today = new Date().toISOString().slice(0, 10);
  if (today !== WINDOW) return Response.json({ skipped: "hors fenêtre", today });

  const report = await sendReminder(SANTA_ID);
  console.log("rappel", JSON.stringify(report));
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
