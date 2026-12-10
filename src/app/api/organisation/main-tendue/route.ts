import { expireRedemption, sendRedemptionOffer } from "@/server/magic/game";

// Main tendue : envoie l'offre à son heure, puis applique l'échéance sans réponse. Sans effet
// avant l'heure ou une fois fait : l'appel peut venir de l'organisation ou d'une page ouverte.

export const maxDuration = 60;

const SANTA_ID = "8dfcf45a-2025-4b73-a37d-9c73e1b648ec";

export async function GET() {
  const offer = await sendRedemptionOffer(SANTA_ID);
  const expiry = await expireRedemption(SANTA_ID);
  console.log("main tendue", JSON.stringify({ offer, expiry }));
  return Response.json({ offer, expiry }, { headers: { "Cache-Control": "no-store" } });
}
