import { sendTrialReminder } from "@/server/magic/game";

// Rappel de l'épreuve des flocons aux joueurs qui ne l'ont pas encore tentée, déclenché par
// l'organisation avec une clé à usage unique (empreinte en base, effacée à l'usage).

export const maxDuration = 60;

const SANTA_ID = "8dfcf45a-2025-4b73-a37d-9c73e1b648ec";

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  if (!key) return Response.json({ error: "unauthorized" }, { status: 401 });
  const report = await sendTrialReminder(SANTA_ID, key);
  console.log("rappel épreuve", JSON.stringify(report));
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
