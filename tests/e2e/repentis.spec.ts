import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import path from "node:path";
import { db, skipWithoutDb } from "./helpers";

// La Nuit des Krampus rend leur place aux Krampus démasqués : un Krampus démasqué en semaine 1
// revient en Père Noël à la fin de la semaine 3, l'annonce paraît dans la gazette, il est
// prévenu, il désigne de nouveau, et son démasquage reste dans l'historique.
skipWithoutDb();
if (existsSync(".env.local")) process.loadEnvFile(".env.local");
const MAIL_DIR = process.env.SANTA_MAIL_DIR ?? "";
test.skip(!MAIL_DIR, "SANTA_MAIL_DIR requis");

type Mail = { to: string; subject: string; text: string };

async function mails(): Promise<Mail[]> {
  const files = existsSync(MAIL_DIR) ? (await readdir(MAIL_DIR)).sort() : [];
  return Promise.all(
    files.map(async (f) => JSON.parse(await readFile(path.join(MAIL_DIR, f), "utf8")) as Mail),
  );
}

async function links(emails: string[]): Promise<Map<string, string>> {
  const found = new Map<string, string>();
  await expect
    .poll(
      async () => {
        for (const mail of await mails()) {
          const link = /https?:\/\/\S+\/lutins\/moi\/\S+\/jeu/.exec(mail.text)?.[0];
          if (emails.includes(mail.to) && link) found.set(mail.to, new URL(link).pathname);
        }
        return found.size;
      },
      { timeout: 30_000 },
    )
    .toBe(emails.length);
  return found;
}

async function rewind(santaId: string, days: number) {
  await db
    .from("magic_games")
    .update({ starts_at: new Date(Date.now() - days * 86_400_000 - 60_000).toISOString() })
    .eq("santa_id", santaId);
}

/** Déchiffre un secret du jeu, comme le serveur (clé de test). */
function secretOf(santaId: string, participantId: string, stored: string): { role?: string } {
  const key = createHash("sha256").update(`envies-santa:${process.env.SANTA_SECRET_KEY}`).digest();
  const [, iv, body, tag] = stored.split(".");
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(iv!, "base64url"));
  decipher.setAAD(Buffer.from(`${santaId}:${participantId}:magic`));
  decipher.setAuthTag(Buffer.from(tag!, "base64url"));
  const text = Buffer.concat([decipher.update(Buffer.from(body!, "base64url")), decipher.final()]);
  return JSON.parse(text.toString("utf8")) as { role?: string };
}

/** Pouvoir déjà joué, chiffré comme le serveur. */
function atoutSecret(santaId: string, participantId: string, value: object): string {
  const key = createHash("sha256").update(`envies-santa:${process.env.SANTA_SECRET_KEY}`).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`${santaId}:${participantId}:atout`));
  const body = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  return [
    "v1",
    iv.toString("base64url"),
    body.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
  ].join(".");
}

async function secrets(santaId: string) {
  const { data } = await db
    .from("magic_players")
    .select("participant_id, secret, out_round")
    .eq("santa_id", santaId);
  return new Map(
    data!.map((r) => [
      r.participant_id,
      { ...secretOf(santaId, r.participant_id, r.secret), outRound: r.out_round },
    ]),
  );
}

test("La Nuit des Krampus : un Krampus démasqué revient en Père Noël", async ({ page }, info) => {
  test.setTimeout(240_000);
  const run = `${info.project.name}-${Date.now()}`;
  const title = `Test e2e repentis ${run}`;
  const people = Array.from({ length: 8 }, (_, i) => ({
    first: `Repenti${String.fromCharCode(65 + i)}`,
    last: `Test${i + 1}`,
    email: `repenti${i + 1}-${run}@exemple.test`,
  }));
  const emails = people.map((p) => p.email);

  await page.goto("/lutins");
  await page.getByLabel("Nom du Secret Santa").fill(title);
  await page.getByLabel("Mot de passe de l'organisation").fill("bouleau");
  await page.getByRole("button", { name: "Créer le Secret Santa" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 15_000 });
  await page
    .getByRole("textbox", { name: /^\d+ thèmes?$/ })
    .fill(people.map((_, i) => `Thème ${i + 1}`).join("\n"));
  for (const [i, p] of people.entries()) {
    if (i >= 3) await page.getByRole("button", { name: "Ajouter un participant" }).click();
    await page.getByLabel(`Prénom du participant ${i + 1}`, { exact: true }).fill(p.first);
    await page.getByLabel(`Nom du participant ${i + 1}`, { exact: true }).fill(p.last);
    await page.getByLabel(`Adresse mail du participant ${i + 1}`, { exact: true }).fill(p.email);
  }
  await page.getByRole("button", { name: "Lancer le tirage" }).click();
  await page.getByRole("button", { name: "Lancer et envoyer les mails" }).click();
  await expect(page.getByText("Tirage vérifié")).toBeVisible({ timeout: 30_000 });

  const start = new Date(Date.now() + 3 * 86_400_000);
  const local = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}-${String(start.getDate()).padStart(2, "0")}T20:00`;
  await page.getByLabel("Début de la partie").fill(local);
  await page.getByLabel("Durée d'une manche (jours)").fill("1");
  await page.getByRole("button", { name: "Ouvrir le jeu" }).click();
  await expect(page.getByText(/^8 joueurs\. Première semaine le/)).toBeVisible({ timeout: 15_000 });

  const { data: santa } = await db.from("santas").select("id").eq("title", title).single();
  const santaId = santa!.id;
  const { data: participants } = await db
    .from("santa_participants")
    .select("id, email, first_name")
    .eq("santa_id", santaId);
  const byId = new Map(participants!.map((p) => [p.id, p]));
  const paths = await links(emails);
  const pathOf = (id: string) => paths.get(byId.get(id)!.email)!;

  // Semaine 1 : trois Pères Noël désignent un Krampus, qui tombe.
  const before = await secrets(santaId);
  const krampus = [...before].find(([, s]) => s.role === "gr")![0];
  const voters = [...before]
    .filter(([, s]) => s.role === "pn")
    .slice(0, 3)
    .map(([id]) => id);
  await db
    .from("magic_votes")
    .insert(voters.map((voter) => ({ santa_id: santaId, round: 1, voter, target: krampus })));
  const name = byId.get(krampus)!.first_name;
  // Tout le monde a déjà joué son pouvoir en semaine 1 : Alibi pour les Krampus, Loupe sinon.
  const ids = [...before.keys()];
  await db.from("magic_atouts").insert(
    [...before].map(([id, s]) => ({
      santa_id: santaId,
      participant_id: id,
      round: 1,
      secret: atoutSecret(
        santaId,
        id,
        s.role === "gr"
          ? { kind: "alibi" }
          : { kind: "loupe", targets: ids.filter((x) => x !== id).slice(0, 2), found: false },
      ),
    })),
  );

  // Fin de la semaine 3 : la Nuit des Krampus. Il revient, Père Noël, et ne peut pas être recruté.
  await rewind(santaId, 3);
  await page.goto(pathOf(voters[0]!));
  await expect(page.getByText(/^Semaine 4 sur 5/)).toBeVisible({ timeout: 20_000 });
  const gazette = page.getByRole("region", { name: "Gazette" });
  await expect(gazette).toContainText(`les lutins ont rendu son bonnet rouge à ${name}`);
  const { data: third } = await db
    .from("magic_rounds")
    .select("data")
    .eq("santa_id", santaId)
    .eq("round", 3)
    .single();
  const night = (third!.data as { night: { returned?: string[]; hidden: number; recruits: number } }).night;
  expect(night.returned).toEqual([name]);
  // L'autre Krampus, toujours caché, et les recrues.
  expect(night.hidden).toBe(1 + night.recruits);
  const after = await secrets(santaId);
  expect(after.get(krampus)).toEqual({ role: "pn", since: 4, caught: 1, outRound: 1 });

  // Prévenu dans la gazette par mail et sur sa page ; il désigne de nouveau.
  await expect
    .poll(
      async () =>
        (await mails()).filter((m) => m.to === byId.get(krampus)!.email && /bonnet rouge/.test(m.text))
          .length,
      { timeout: 30_000 },
    )
    .toBe(1);
  await page.goto(pathOf(krampus));
  await page.getByRole("button", { name: "Retourner la carte" }).click();
  await expect(page.getByRole("region", { name: "Mon rôle" })).toContainText("Père Noël");
  await expect(page.getByText(/les lutins vous ont rendu votre bonnet rouge/)).toBeVisible({
    timeout: 15_000,
  });
  const panel = page.getByRole("region", { name: "Votre suspect" });
  await expect(panel).toContainText("Votre suspect de la semaine 4");
  const other = byId.get(voters[1]!)!.first_name;
  await panel.getByRole("button", { name: other, exact: true }).click();
  await expect(panel).toContainText(`Vous soupçonnez ${other}.`, { timeout: 15_000 });

  // Nouveau rôle, nouveau pouvoir : il joue la Loupe, l'Alibi de son ancien rôle reste en mémoire.
  const atout = page.getByRole("region", { name: "Votre pouvoir" });
  await expect(atout).toContainText("Les lutins vous ont rendu un pouvoir pour la fin de la partie.");
  await expect(atout).toContainText("Avant la Nuit des Krampus · L'Alibi");
  const [x, y] = voters.map((id) => byId.get(id)!.first_name);
  await atout.getByRole("button", { name: x!, exact: true }).click();
  await atout.getByRole("button", { name: y!, exact: true }).click();
  await atout.getByRole("button", { name: "Jouer la loupe" }).click();
  await atout.getByRole("button", { name: "Oui, jouer la loupe" }).click();
  await expect(atout).toContainText(`les lutins ont regardé de près ${x} et ${y}`, { timeout: 15_000 });

  // Une recrue de la Nuit, qui avait joué sa Loupe, peut jouer un pouvoir de Krampus.
  const recruit = [...after].find(([, s]) => s.role === "gr" && (s as { since?: number }).since === 4)![0];
  await page.goto(pathOf(recruit));
  const theirs = page.getByRole("region", { name: "Votre pouvoir" });
  await expect(theirs).toContainText("Avant la Nuit des Krampus · La Loupe", { timeout: 15_000 });
  await theirs.getByRole("radio", { name: /^L'Alibi/ }).click();
  await theirs.getByRole("button", { name: "Jouer l'alibi" }).click();
  await theirs.getByRole("button", { name: "Oui, jouer l'alibi" }).click();
  await expect(theirs).toContainText("Votre alibi vous couvre les semaines 4 et 5", { timeout: 15_000 });

  // Un Père Noël resté fidèle reçoit lui aussi une nouvelle Loupe.
  const faithful = [...after].find(
    ([id, s]) => id !== krampus && s.role === "pn" && !(s as { since?: number }).since,
  )![0];
  await page.goto(pathOf(faithful));
  const loyal = page.getByRole("region", { name: "Votre pouvoir" });
  await expect(loyal).toContainText("Les lutins vous ont rendu un pouvoir pour la fin de la partie.", {
    timeout: 15_000,
  });
  await expect(loyal).toContainText("Avant la Nuit des Krampus · La Loupe");
  await expect(loyal.getByRole("button", { name: "Jouer la loupe" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Gazette" })).toContainText(
    "les lutins ont rendu à chacun un pouvoir",
  );

  // Les autres le voient de nouveau parmi les joueurs à désigner.
  await page.goto(pathOf(voters[0]!));
  await expect(
    page.getByRole("region", { name: "Votre suspect" }).getByRole("button", { name, exact: true }),
  ).toBeVisible({ timeout: 15_000 });
});
