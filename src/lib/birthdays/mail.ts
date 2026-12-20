import { ageLabel, countdownLabel, countdownPhrase, formatWeekday, monthName, type Upcoming } from "./dates";
import type { DayPlan, PlanBirthday } from "./plan";

// Contenu des mails d'anniversaire (texte et HTML). Pur : l'envoi est dans src/server/birthdays.

export type BirthdayMailContent = { subject: string; text: string; html: string };

const escape = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** « de janvier », « d'avril ». */
export function ofMonth(m: number): string {
  const name = monthName(m);
  return /^[aeiouéâ]/.test(name) ? `d'${name}` : `de ${name}`;
}

const others = (n: number) => (n === 1 ? "et 1 autre rappel" : `et ${n} autres rappels`);

export function daySubject(plan: DayPlan): string {
  if (plan.month) return `Les anniversaires ${ofMonth(plan.month.month)}`;
  const [first, ...rest] = plan.reminders;
  if (!first) return "Anniversaires";
  const base = `Anniversaire de ${first.name} : ${countdownPhrase(first.inDays)}`;
  return rest.length ? `${base}, ${others(rest.length)}` : base;
}

const FOOTER =
  "Vous recevez ce mail parce que les rappels sont activés dans votre carnet. Pour les arrêter, ouvrez le carnet, puis « Les rappels ».";

// --- HTML -------------------------------------------------------------------------------

const C = {
  bg: "#F3EBDD",
  paper: "#FBF6EC",
  ink: "#2B2416",
  soft: "#4A3F2C",
  muted: "#6B5A3E",
  ochre: "#7A4512",
  line: "#E2D6BF",
};

function page(body: string): string {
  return `<!doctype html><html lang="fr"><body style="margin:0;background:${C.bg};font-family:Georgia,serif;color:${C.ink}">
<div style="max-width:520px;margin:0 auto;padding:40px 24px">
<p style="font-family:Arial,sans-serif;font-size:12px;letter-spacing:.2em;text-transform:uppercase;color:${C.muted};margin:0 0 18px">Anniversaires</p>
${body}
</div></body></html>`;
}

const p = (text: string, style = "") =>
  `<p style="font-size:17px;line-height:1.5;margin:0 0 16px;${style}">${text}</p>`;

function button(url: string, label: string): string {
  return `<p style="margin:28px 0 0"><a href="${escape(url)}" style="display:inline-block;background:${C.ink};color:#F7F1E6;text-decoration:none;font-family:Arial,sans-serif;font-weight:600;font-size:16px;padding:14px 26px;border-radius:999px">${escape(label)}</a></p>`;
}

function meta(parts: (string | null)[]): string {
  return parts.filter(Boolean).join(" · ");
}

function reminderCard(r: Upcoming<PlanBirthday>): string {
  const when = countdownLabel(r.inDays);
  const line = meta([formatWeekday(r.next), r.age !== null ? ageLabel(r.age) : null]);
  return `<div style="margin:0 0 14px;padding:20px 22px;border:1px solid ${C.line};border-radius:20px;background:${C.paper}">
<p style="font-family:Arial,sans-serif;font-size:12px;font-weight:700;letter-spacing:.16em;text-transform:uppercase;color:${C.ochre};margin:0 0 6px">${escape(when)}</p>
<p style="font-size:28px;line-height:1.15;margin:0 0 6px">${escape(r.name)}</p>
<p style="font-family:Arial,sans-serif;font-size:15px;color:${C.soft};margin:0">${escape(line)}</p>
${r.note ? `<p style="font-size:16px;font-style:italic;line-height:1.45;color:${C.soft};margin:10px 0 0">${escape(r.note)}</p>` : ""}
${r.listUrl ? `<p style="font-family:Arial,sans-serif;font-size:15px;margin:12px 0 0"><a href="${escape(r.listUrl)}" style="color:${C.ink};font-weight:600">Voir sa liste d'envies</a></p>` : ""}
</div>`;
}

function monthTable(entries: NonNullable<DayPlan["month"]>["entries"]): string {
  const rows = entries
    .map(
      (e) => `<tr>
<td style="width:56px;padding:12px 0;border-top:1px solid ${C.line};vertical-align:top;font-size:26px;line-height:1">${e.date.d}</td>
<td style="padding:12px 0;border-top:1px solid ${C.line};vertical-align:top">
<span style="font-size:18px">${escape(e.name)}</span><br>
<span style="font-family:Arial,sans-serif;font-size:14px;color:${C.muted}">${escape(meta([formatWeekday(e.date), e.age !== null ? ageLabel(e.age) : null]))}</span>
${e.listUrl ? `<br><a href="${escape(e.listUrl)}" style="font-family:Arial,sans-serif;font-size:14px;color:${C.ink};font-weight:600">Sa liste d'envies</a>` : ""}
</td></tr>`,
    )
    .join("");
  return `<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;border-bottom:1px solid ${C.line}">${rows}</table>`;
}

// --- Mails ------------------------------------------------------------------------------

/** Mail du jour : rappels, et le 1er du mois la synthèse du mois. */
export function dayMail(ownerName: string, plan: DayPlan, bookUrl: string): BirthdayMailContent {
  const subject = daySubject(plan);
  const text: string[] = [`Bonjour ${ownerName},`, ""];
  let body = p(`Bonjour ${escape(ownerName)},`);

  if (plan.reminders.length) {
    text.push(plan.reminders.length > 1 ? "Vos rappels du jour :" : "Votre rappel du jour :", "");
    for (const r of plan.reminders) {
      text.push(
        `${countdownLabel(r.inDays)} : ${r.name}, ${meta([formatWeekday(r.next), r.age !== null ? ageLabel(r.age) : null])}`,
      );
      if (r.note) text.push(`  ${r.note}`);
      if (r.listUrl) text.push(`  Sa liste d'envies : ${r.listUrl}`);
    }
    text.push("");
    body += plan.reminders.map(reminderCard).join("");
  }

  if (plan.month) {
    const title = `Les anniversaires ${ofMonth(plan.month.month)}`;
    text.push(`${title} :`, "");
    for (const e of plan.month.entries) {
      text.push(`${e.date.d} : ${e.name}${e.age !== null ? `, ${ageLabel(e.age)}` : ""}`);
    }
    text.push("");
    body += `<h2 style="font-weight:400;font-size:28px;line-height:1.15;margin:${plan.reminders.length ? "30px" : "4px"} 0 14px">${escape(title)}</h2>`;
    body += monthTable(plan.month.entries);
  }

  text.push("Ouvrir mon carnet :", bookUrl, "", FOOTER);
  body += button(bookUrl, "Ouvrir mon carnet");
  body += `<p style="font-family:Arial,sans-serif;font-size:13px;line-height:1.5;color:${C.muted};margin:28px 0 0">${escape(FOOTER)}</p>`;
  return { subject, text: text.join("\n"), html: page(body) };
}

/** Mail d'essai, envoyé depuis le carnet : il montre les prochains anniversaires. */
export function testMail(
  ownerName: string,
  upcoming: Upcoming<PlanBirthday>[],
  bookUrl: string,
): BirthdayMailContent {
  const subject = "Mail d'essai : vos rappels d'anniversaire";
  const next = upcoming.slice(0, 5);
  const intro = "Ce mail vérifie que les rappels arrivent bien.";
  const spam = "Si ce mail est arrivé dans les indésirables, marquez-le comme « non spam ».";
  const text = [
    `Bonjour ${ownerName},`,
    "",
    intro,
    spam,
    "",
    ...(next.length
      ? [
          "Les prochains anniversaires :",
          ...next.map((r) => `${countdownLabel(r.inDays)} : ${r.name}, ${formatWeekday(r.next)}`),
        ]
      : ["Votre carnet est encore vide."]),
    "",
    "Ouvrir mon carnet :",
    bookUrl,
  ].join("\n");
  const list = next.length
    ? `<h2 style="font-weight:400;font-size:26px;line-height:1.15;margin:26px 0 14px">Les prochains anniversaires</h2>${next.map(reminderCard).join("")}`
    : p("Votre carnet est encore vide.");
  const body =
    p(`Bonjour ${escape(ownerName)},`) +
    p(escape(intro)) +
    p(escape(spam), `font-size:15px;color:${C.soft}`) +
    list +
    button(bookUrl, "Ouvrir mon carnet");
  return { subject, text, html: page(body) };
}
