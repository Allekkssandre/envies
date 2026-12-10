import { closeLoupeVote } from "@/server/magic/game";

// Clôture de la Loupe collective et résultat à tous. Sans effet avant l'échéance (sauf si tout
// le monde a voté) ou une fois le vote clos.

export const maxDuration = 60;

const SANTA_ID = "8dfcf45a-2025-4b73-a37d-9c73e1b648ec";

export async function GET() {
  const report = await closeLoupeVote(SANTA_ID);
  console.log("loupe collective", JSON.stringify(report));
  return Response.json(report, { headers: { "Cache-Control": "no-store" } });
}
