import { z } from "zod";
import { isValidDate, parisToday } from "./dates";
import { NAME_MAX } from "./parse";

// Règles partagées par le navigateur (aide immédiate) et le serveur (contrôle final).

export const BOOK_LIMITS = { ownerName: 40, note: 300, email: 254 } as const;

export const emailSchema = z
  .string()
  .trim()
  .max(BOOK_LIMITS.email)
  .pipe(z.email("Cette adresse mail n'est pas valable."));

export const createBookSchema = z.object({
  ownerName: z
    .string()
    .trim()
    .min(1, "Écrivez votre prénom.")
    .max(BOOK_LIMITS.ownerName, `${BOOK_LIMITS.ownerName} caractères au plus.`),
  email: emailSchema,
  password: z.string().min(4, "4 caractères au moins.").max(200),
  website: z.string().max(200).optional(),
});

export const birthdayFields = z
  .object({
    name: z.string().trim().min(1, "Ajoutez le prénom.").max(NAME_MAX, `${NAME_MAX} caractères au plus.`),
    day: z.number().int().min(1).max(31),
    month: z.number().int().min(1).max(12),
    year: z.number().int().min(1900).nullable(),
  })
  .refine((b) => isValidDate(b.day, b.month, b.year), { message: "Cette date n'existe pas.", path: ["day"] })
  .refine((b) => b.year === null || b.year <= parisToday().y, {
    message: "L'année de naissance est dans le futur.",
    path: ["year"],
  });

export const birthdayUpdateSchema = z.object({
  id: z.uuid(),
  fields: birthdayFields,
  note: z
    .string()
    .trim()
    .max(BOOK_LIMITS.note, `${BOOK_LIMITS.note} caractères au plus.`)
    .transform((s) => s || null),
  listId: z.uuid().nullable(),
});

export type BirthdayFields = z.input<typeof birthdayFields>;
