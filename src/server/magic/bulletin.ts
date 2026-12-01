import "server-only";
import { siteUrl } from "@/lib/siteUrl";
import { getServiceDb } from "@/server/db/client";
import { decryptToken } from "@/server/santa/crypto";
import { type Mail, sendMail } from "@/server/santa/mail";

// Bulletin météo du Pôle Nord : une communication unique envoyée à tous les joueurs d'un
// Secret Santa (La Magie de Noël). L'affiche est hébergée dans /public ; le mail la montre
// en image, avec le lien personnel du joueur vers le jeu. Envoi par la même boîte que les
// autres mails du jeu (server/santa/mail.ts).

const SUBJECT = "Bulletin météo du Pôle Nord : avis de grand froid";
const imageUrl = () => `${siteUrl()}/magie/bulletin-meteo.png`;
const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

export function bulletinMail(to: string, firstName: string, gameUrl: string | null): Mail {
  const text = [
    `Bonjour ${firstName},`,
    "",
    "Vigilance Rouge sur le Pôle Nord : grand froid, vent de trahison et verglas de Magie.",
    "Un vent de trahison semble souffler sur le Pôle Nord, gelant les cœurs et brûlant les doigts… ou peut-être l'inverse.",
    ...(gameUrl ? ["", "Voir mon rôle :", gameUrl] : []),
    "",
    "Les lutins — Secret Santa, La Magie de Noël",
  ].join("\n");
  const button = gameUrl
    ? `<p style="margin:22px 0 0"><a href="${escape(gameUrl)}" style="display:inline-block;background:#CE2130;color:#fff;text-decoration:none;font-family:Arial,sans-serif;font-weight:700;font-size:15px;padding:13px 26px;border-radius:999px">Voir mon rôle</a></p>`
    : "";
  const html = `<!doctype html><html lang="fr"><body style="margin:0;background:#E7EEF2;font-family:Arial,sans-serif;color:#17262F">
<div style="max-width:640px;margin:0 auto;padding:26px 18px 34px">
<img src="${imageUrl()}" width="604" alt="Bulletin météo du Pôle Nord — Vigilance Rouge" style="width:100%;height:auto;border-radius:14px;display:block;border:1px solid #CBD8DF"/>
<p style="font-size:15px;line-height:1.5;color:#3A4C56;margin:20px 4px 0">Secteur du Pôle Nord · validité 24 h. Désignez la personne que vous soupçonnez avant la tombée de la nuit.</p>
${button}
<p style="font-size:12px;color:#8296A1;margin:26px 4px 0">Secret Santa · La Magie de Noël · Prochain bulletin dimanche 6 décembre à 21:00.</p>
</div></body></html>`;
  return { to, toName: firstName, subject: SUBJECT, text, html };
}

/** Envoie le bulletin à chaque joueur du Secret Santa, avec son lien personnel vers le jeu. */
export async function sendBulletin(santaId: string): Promise<{ sent: number; total: number }> {
  const db = getServiceDb();
  const { data } = await db
    .from("santa_participants")
    .select("id, first_name, email, token_enc")
    .eq("santa_id", santaId)
    .order("position");
  const rows = data ?? [];
  let sent = 0;
  for (const p of rows) {
    const token = p.token_enc ? decryptToken(santaId, p.id, p.token_enc) : null;
    const gameUrl = token ? `${siteUrl()}/lutins/moi/${token}/jeu` : null;
    const res = await sendMail(bulletinMail(p.email, p.first_name, gameUrl));
    if (res.ok) sent++;
  }
  return { sent, total: rows.length };
}

/** Aperçu du mail (sans envoi), pour vérifier le rendu dans un navigateur. */
export function bulletinPreviewHtml(): string {
  return bulletinMail("apercu@exemple.fr", "Lutin", `${siteUrl()}/lutins/moi/apercu/jeu`).html;
}
