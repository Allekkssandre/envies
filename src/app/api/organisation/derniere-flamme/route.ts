import { sendLastFlame } from "@/server/magic/game";

// Le dernier soir : un mail aux Pères Noël, un autre aux Krampus. Déclenché par l'organisation
// avec une clé à usage unique (empreinte en base, effacée à l'usage).

export const maxDuration = 60;

const SANTA_ID = "8dfcf45a-2025-4b73-a37d-9c73e1b648ec";

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  if (!key) return Response.json({ error: "unauthorized" }, { status: 401 });
  const report = await sendLastFlame(SANTA_ID, key);
  console.log("dernière flamme", JSON.stringify(report));
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
