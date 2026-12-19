/** Un anniversaire tel que le carnet l'affiche. */
export type BirthdayRow = {
  id: string;
  name: string;
  day: number;
  month: number;
  year: number | null;
  note: string | null;
  listId: string | null;
  /** Liste d'envies liée, si elle existe encore et se lit publiquement. */
  list: { slug: string; title: string } | null;
};

/** Une liste d'envies du site, à lier à un anniversaire. */
export type ListOption = { id: string; slug: string; title: string; ownerName: string };

export type BookView = {
  id: string;
  slug: string;
  ownerName: string;
  email: string | null;
  reminders: boolean;
  birthdays: BirthdayRow[];
  lists: ListOption[];
  /** Lien secret du carnet (`#cle=…`). */
  secretUrl: string;
  /** Un moyen d'envoi des mails est configuré sur le serveur. */
  mailReady: boolean;
};
