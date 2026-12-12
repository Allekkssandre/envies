import "server-only";
import { getServiceDb } from "@/server/db/client";

/** Le film de la révélation est privé : un lien signé, valable quelques heures, par partie. */
export async function revealFilmUrl(santaId: string): Promise<string | null> {
  const { data, error } = await getServiceDb()
    .storage.from("films")
    .createSignedUrl(`${santaId}.mp4`, 6 * 60 * 60);
  return error || !data ? null : data.signedUrl;
}

/** Un film existe pour cette partie : le mail de révélation invite alors à le voir. */
export async function hasRevealFilm(santaId: string): Promise<boolean> {
  const name = `${santaId}.mp4`;
  try {
    const { data, error } = await getServiceDb().storage.from("films").list("", { search: name, limit: 1 });
    return !error && (data ?? []).some((o) => o.name === name);
  } catch {
    return false;
  }
}
