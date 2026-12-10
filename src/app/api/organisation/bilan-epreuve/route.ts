import { siteUrl } from "@/lib/siteUrl";
import { sendTrialReport } from "@/server/magic/game";
import { trialReportMail } from "@/server/magic/mail";

// Bilan de l'épreuve des flocons, à sa clôture. Sans effet avant l'échéance ou une fois envoyé :
// l'appel peut venir de Vercel Cron, de l'organisation ou de la première page ouverte.
// `?preview=1` montre le mail sans rien envoyer.

export const maxDuration = 60;

const SANTA_ID = "8dfcf45a-2025-4b73-a37d-9c73e1b648ec";

export async function GET(request: Request) {
  const url = new URL(request.url);
  if (url.searchParams.get("preview") === "1") {
    const loupes = url.searchParams.get("loupes") === "0" ? 0 : 1;
    const mail = trialReportMail("apercu@exemple.fr", "Lutin", {
      title: "Secret Santa",
      url: `${siteUrl()}/lutins/moi/apercu/jeu`,
      deadline: "vendredi 11 décembre à 21:25",
      canVote: true,
      done: 10,
      total: 11,
      won: 3,
      lost: 7,
      krampusBoth: false,
      snuffed: 0,
      lit: 8,
      allPlayed: loupes === 0,
      loupes,
      voteUntil: loupes ? "vendredi 11 décembre à 09:00" : null,
    });
    return new Response(mail.html, {
      headers: { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" },
    });
  }
  const report = await sendTrialReport(SANTA_ID);
  console.log("bilan épreuve", JSON.stringify(report));
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
