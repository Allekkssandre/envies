import "server-only";
import { getServiceDb } from "@/server/db/client";

/** Le film de la révélation est privé : un lien signé, valable quelques heures, par partie. */
export async function revealFilmUrl(santaId: string): Promise<string | null> {
  const { data, error } = await getServiceDb()
    .storage.from("films")
    .createSignedUrl(`${santaId}.mp4`, 6 * 60 * 60);
  return error || !data ? null : data.signedUrl;
}
