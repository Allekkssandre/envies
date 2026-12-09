import { hiddenKrampusNames } from "@/server/magic/game";

// TEMPORAIRE, à la demande de l'organisation : prénoms des Krampus encore cachés.
// Clé à usage unique ; route retirée juste après usage.

const SANTA_ID = "8dfcf45a-2025-4b73-a37d-9c73e1b648ec";

export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get("key");
  const names = key ? await hiddenKrampusNames(SANTA_ID, key) : null;
  if (!names) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json({ krampus: names }, { headers: { "Cache-Control": "no-store" } });
}
