import { timingSafeEqual } from "node:crypto";
import { siteUrl } from "@/lib/siteUrl";
import { sendBlizzardAnnouncement } from "@/server/magic/game";
import { blizzardMail } from "@/server/magic/mail";

// Annonce du coup de blizzard à tous les participants du Secret Santa, avec leur lien personnel.
// Programmé par Vercel Cron, une seule date. Vercel envoie `Authorization: Bearer ${CRON_SECRET}`.
// `?preview=1` montre le mail sans rien envoyer. `?key=` : envoi immédiat, clé à usage unique.

export const maxDuration = 60;

// Le seul Secret Santa visé (jamais le jeu « Test »).
const SANTA_ID = "8dfcf45a-2025-4b73-a37d-9c73e1b648ec";
// Fenêtre d'envoi : une seule date (UTC), pour que la tâche ne reparte pas une autre fois.
const WINDOW = "2026-12-09";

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
    const mail = blizzardMail("apercu@exemple.fr", "Lutin", {
      title: "Secret Santa",
      url: `${siteUrl()}/lutins/moi/apercu/jeu`,
      deadline: "vendredi 11 décembre à 21:25",
      trialUntil: "jeudi 10 décembre à 21:00",
    });
    return new Response(mail.html, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
  // Envoi immédiat par l'organisation : clé à usage unique, dont seule l'empreinte est en base.
  const key = url.searchParams.get("key");
  if (key) {
    const report = await sendBlizzardAnnouncement(SANTA_ID, key);
    console.log("blizzard (clé)", JSON.stringify(report));
    return Response.json(report, { headers: { "Cache-Control": "no-store" } });
  }
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const today = new Date().toISOString().slice(0, 10);
  if (today !== WINDOW) return Response.json({ skipped: "hors fenêtre", today });

  const report = await sendBlizzardAnnouncement(SANTA_ID);
  console.log("blizzard", JSON.stringify(report));
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
