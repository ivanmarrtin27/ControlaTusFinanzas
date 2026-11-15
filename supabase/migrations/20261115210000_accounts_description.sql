-- Optional free-text note on accounts (user-facing).
alter table public.accounts
  add column if not exists description text;

comment on column public.accounts.description is
  'Optional free-text note for the account (user-facing).';
