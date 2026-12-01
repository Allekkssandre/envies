import { timingSafeEqual } from "node:crypto";
import { getServiceDb } from "@/server/db/client";
import { bulletinPreviewHtml, sendBulletin } from "@/server/magic/bulletin";

// Envoi unique du Bulletin météo du Pôle Nord aux joueurs du Secret Santa.
// Programmé par Vercel Cron (06:00 UTC = 07:00 Paris en hiver) le 2 décembre.
// Vercel envoie `Authorization: Bearer ${CRON_SECRET}`. `?preview=1` montre le mail sans envoyer.

export const maxDuration = 60;

// Le seul Secret Santa visé (jamais le jeu « Test »).
const SANTA_ID = "8dfcf45a-2025-4b73-a37d-9c73e1b648ec";
// Fenêtre d'envoi : une seule date, pour que la tâche ne reparte pas une autre fois.
const WINDOW = "2026-12-02";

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
    return new Response(bulletinPreviewHtml(), {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
  if (!authorized(request)) return Response.json({ error: "unauthorized" }, { status: 401 });

  const today = new Date().toISOString().slice(0, 10);
  if (today !== WINDOW) return Response.json({ skipped: "hors fenêtre", today });

  const { data: game } = await getServiceDb()
    .from("magic_games")
    .select("status")
    .eq("santa_id", SANTA_ID)
    .maybeSingle();
  if (!game || game.status !== "playing") return Response.json({ skipped: "partie non active" });

  const report = await sendBulletin(SANTA_ID);
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
