import { expect, test } from "@playwright/test";
import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { db, skipWithoutDb } from "./helpers";

// La Nuit des Krampus, la flamme et le Miracle de Noël, de bout en bout : 8 joueurs, trois
// semaines sans désignation (la Magie baisse), la Nuit recrute et confie les premières flammes,
// une flamme passe de main en main, la Magie s'éteint en semaine 4 alors que des bougies
// brûlent, et la révélation rallume la Magie.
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

test("La Nuit des Krampus, la flamme et le Miracle de Noël", async ({ page }, info) => {
  test.setTimeout(240_000);
  const run = `${info.project.name}-${Date.now()}`;
  const title = `Test e2e flamme ${run}`;
  const people = Array.from({ length: 8 }, (_, i) => ({
    first: `Flamme${String.fromCharCode(65 + i)}`,
    last: `Test${i + 1}`,
    email: `flamme${i + 1}-${run}@exemple.test`,
  }));
  const emails = people.map((p) => p.email);

  await page.goto("/lutins");
  await page.getByLabel("Nom du Secret Santa").fill(title);
  await page.getByLabel("Mot de passe de l'organisation").fill("bouleau");
  await page.getByRole("button", { name: "Créer le Secret Santa" }).click();
  await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible({ timeout: 15_000 });
  const organizerUrl = page.url();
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

  // Trois semaines sans désignation : 8 − 3 × 2 = 2. La Nuit des Krampus tombe à la fin de la
  // semaine 3 : une recrue au moins, et deux premières flammes confiées par les lutins.
  await rewind(santaId, 3);
  const first = paths.get(emails[0]!)!;
  await page.goto(first);
  await expect(page.getByText(/^Semaine 4 sur 5/)).toBeVisible({ timeout: 20_000 });
  const gazette = page.getByRole("region", { name: "Gazette" });
  await expect(gazette).toContainText("La Nuit des Krampus");
  await expect(gazette).toContainText("Les lutins ont confié les 2 premières flammes");
  const { data: third } = await db
    .from("magic_rounds")
    .select("data")
    .eq("santa_id", santaId)
    .eq("round", 3)
    .single();
  const night = (third!.data as { night: { recruits: number; hidden: number } }).night;
  expect(night.recruits).toBeGreaterThanOrEqual(1);
  expect(night.hidden).toBe(2 + night.recruits);

  const { data: seeds } = await db
    .from("magic_flames")
    .select("participant_id, lit_round, giver, passed_to")
    .eq("santa_id", santaId);
  expect(seeds).toHaveLength(2);
  for (const s of seeds!) {
    expect(s.lit_round).toBe(3);
    expect(s.giver).toBeNull();
  }

  // Un porteur de flamme la confie à quelqu'un.
  const holder = seeds![0]!.participant_id;
  await page.goto(pathOf(holder));
  const flame = page.getByRole("region", { name: "La flamme" });
  await expect(flame).toContainText("Votre bougie brûle. À qui confier la flamme ?", { timeout: 15_000 });
  const targets = flame.getByRole("list", { name: "À qui confier la flamme" }).getByRole("button");
  // Ni soi-même, ni l'autre porteur de flamme : 8 − 2.
  await expect(targets).toHaveCount(6);
  const receiverName = (await targets.first().innerText()).trim().split("\n").at(-1)!.trim();
  await targets.first().click();
  await flame.getByRole("button", { name: `Confier la flamme à ${receiverName}` }).click();
  await flame.getByRole("button", { name: `Oui, confier la flamme à ${receiverName}` }).click();
  await expect(flame).toContainText(`Vous avez confié la flamme à ${receiverName}.`, { timeout: 15_000 });

  // Le receveur est prévenu par mail, sans savoir qui la lui a confiée, et allume sa bougie.
  const receiver = participants!.find((p) => p.first_name === receiverName)!;
  await expect
    .poll(
      async () =>
        (await mails()).filter((m) => m.to === receiver.email && /flamme vous a été confiée/.test(m.subject))
          .length,
      {
        timeout: 30_000,
      },
    )
    .toBe(1);
  const notice = (await mails()).find(
    (m) => m.to === receiver.email && /flamme vous a été confiée/.test(m.subject),
  )!;
  expect(notice.text).not.toContain(byId.get(holder)!.first_name);
  await page.goto(pathOf(receiver.id));
  const theirs = page.getByRole("region", { name: "La flamme" });
  await expect(theirs).toContainText("Une flamme vous a été confiée.", { timeout: 15_000 });
  await theirs.getByRole("button", { name: "Allumer ma bougie" }).click();
  await expect(theirs).toContainText("Votre bougie brûle.", { timeout: 15_000 });

  // Semaine 4 sans désignation : 2 − 3 Krampus cachés au moins = 0. La Magie s'éteint, mais
  // trois bougies brûlent : la partie continue, Magie éteinte, jusqu'à la semaine 5.
  await rewind(santaId, 4);
  await page.reload();
  await expect(page.getByText(/^Semaine 5 sur 5/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/la partie continue jusqu'à la dernière semaine/).first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Gazette" })).toContainText("La Magie de Noël s'est éteinte");
  const { data: held } = await db
    .from("magic_games")
    .select("status, winner, magic, round")
    .eq("santa_id", santaId)
    .single();
  expect(held).toEqual({ status: "playing", winner: null, magic: 0, round: 4 });

  // Semaine 5 : la Magie reste éteinte, la victoire attend la révélation.
  await rewind(santaId, 5);
  await page.reload();
  await expect(page.getByText(/^Partie terminée/)).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText(/des bougies brûlent encore/).first()).toBeVisible();
  const { data: suspended } = await db
    .from("magic_games")
    .select("status, winner, magic")
    .eq("santa_id", santaId)
    .single();
  expect(suspended).toEqual({ status: "over", winner: null, magic: 0 });

  // La révélation : le Miracle rallume la Magie, une bougie par point.
  await page.goto(organizerUrl);
  await expect(page.getByText(/le Miracle de Noël aura lieu quand vous révélerez les rôles/)).toBeVisible({
    timeout: 15_000,
  });
  await page.getByRole("button", { name: "Révéler les rôles et le classement" }).click();
  await expect(page.getByText(/Rôles et classement révélés\.$/)).toBeVisible({ timeout: 15_000 });
  const { data: relit } = await db
    .from("magic_games")
    .select("status, winner, magic")
    .eq("santa_id", santaId)
    .single();
  expect(relit).toEqual({ status: "revealed", winner: "pn", magic: 3 });

  await page.goto(first);
  await expect(page.getByRole("region", { name: "Gazette" })).toContainText("Le Miracle de Noël", {
    timeout: 15_000,
  });
  await expect(page.getByText(/Les bougies ont rallumé la Magie/).first()).toBeVisible();
  // Les coulisses : les recrues de la Nuit et le chemin de la flamme.
  const backstage = page.getByRole("region", { name: "Les coulisses" });
  await expect(backstage).toContainText("Pendant la Nuit des Krampus");
  await expect(backstage).toContainText("Le chemin de la flamme");
  await expect(backstage).toContainText(`${receiverName} (bougie allumée)`);
  await expect
    .poll(
      async () => (await mails()).filter((m) => emails.includes(m.to) && /révélés$/.test(m.subject)).length,
      {
        timeout: 30_000,
      },
    )
    .toBe(8);
  const reveal = (await mails()).find((m) => emails.includes(m.to) && /révélés$/.test(m.subject))!;
  expect(reveal.text).toContain("Le Miracle de Noël");
  expect(reveal.text).toContain("3 bougies brûlaient encore");
  // Le Miracle est raconté dans le mail de révélation, sans gazette à part.
  expect((await mails()).filter((m) => emails.includes(m.to) && /révélation/i.test(m.subject))).toHaveLength(
    0,
  );
});
