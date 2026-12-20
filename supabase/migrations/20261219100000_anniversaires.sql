-- Anniversaires (docs/15-anniversaires.md) : carnets privés d'anniversaires, rappels par mail.
-- Rien n'est lisible avec la clé publique : RLS activée sans politique, droits retirés à anon.

create table public.birthday_books (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{3,90}$'),
  owner_name  text not null check (length(trim(owner_name)) between 1 and 40),
  email       text check (email is null or length(email) between 3 and 254),
  reminders   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table public.birthday_book_secrets (
  book_id       uuid primary key references public.birthday_books (id) on delete cascade,
  password_hash text not null,
  edit_key      text not null unique,
  auth_version  integer not null default 1
);

create table public.birthdays (
  id          uuid primary key default gen_random_uuid(),
  book_id     uuid not null references public.birthday_books (id) on delete cascade,
  name        text not null check (length(trim(name)) between 1 and 60),
  day         smallint not null check (day between 1 and 31),
  month       smallint not null check (month between 1 and 12),
  year        smallint check (year is null or year between 1900 and 2100),
  note        text check (note is null or length(note) <= 300),
  list_id     uuid references public.lists (id) on delete set null,
  deleted_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index birthdays_book_idx on public.birthdays (book_id, month, day) where deleted_at is null;
create index birthdays_list_idx on public.birthdays (list_id);
create index birthdays_deleted_idx on public.birthdays (deleted_at) where deleted_at is not null;

-- Un mail par carnet et par jour au plus : la ligne est posée avant l'envoi.
create table public.birthday_mails (
  book_id    uuid not null references public.birthday_books (id) on delete cascade,
  sent_on    date not null,
  kinds      text not null,
  error      text,
  created_at timestamptz not null default now(),
  primary key (book_id, sent_on)
);

alter table public.birthday_books        enable row level security;
alter table public.birthday_book_secrets enable row level security;
alter table public.birthdays             enable row level security;
alter table public.birthday_mails        enable row level security;
revoke all on public.birthday_books, public.birthday_book_secrets, public.birthdays, public.birthday_mails
  from anon, authenticated;

create trigger birthday_books_updated_at
  before update on public.birthday_books
  for each row execute function public.set_updated_at();
create trigger birthdays_updated_at
  before update on public.birthdays
  for each row execute function public.set_updated_at();
