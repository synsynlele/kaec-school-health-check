-- Corporate KAEC-NG only. No modification to school finance or balances.
-- A submitted snapshot is immutable; review is one independent status decision.
create table public.kaec_hq_cash_reviews (
  id uuid primary key default gen_random_uuid(),
  as_of date not null,
  input jsonb not null check (jsonb_typeof(input) = 'object' and octet_length(input::text) <= 12000),
  created_by uuid not null references auth.users(id),
  created_at timestamptz not null default now(),
  status text not null default 'submitted' check (status in ('submitted','verified','returned')),
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  review_note text check (char_length(review_note) between 15 and 1000),
  constraint cash_review_date_matches check (input->>'asOf' is not null and input->>'asOf'=as_of::text),
  constraint cash_review_independent check (
    (status='submitted' and reviewed_by is null and reviewed_at is null and review_note is null)
    or (status in ('verified','returned') and reviewed_by is not null and reviewed_by<>created_by and reviewed_at is not null and review_note is not null)
  )
);
create index kaec_hq_cash_reviews_recent_idx on public.kaec_hq_cash_reviews(as_of desc,created_at desc);
alter table public.kaec_hq_cash_reviews enable row level security;
revoke all on public.kaec_hq_cash_reviews from anon, authenticated, public;
grant select, insert, update on public.kaec_hq_cash_reviews to service_role;
create function public.kaec_hq_cash_review_immutable() returns trigger
language plpgsql set search_path = pg_catalog, public as $$
begin
  if tg_op = 'DELETE' then raise exception 'Cash reviews cannot be deleted'; end if;
  if old.status <> 'submitted' or new.status not in ('verified','returned')
      or new.id is distinct from old.id or new.input is distinct from old.input
      or new.as_of is distinct from old.as_of or new.created_by is distinct from old.created_by
      or new.created_at is distinct from old.created_at then
    raise exception 'Only a pending cash review can receive an independent decision';
  end if;
  return new;
end;
$$;
revoke all on function public.kaec_hq_cash_review_immutable() from public;
create trigger kaec_hq_cash_review_protect
before update or delete on public.kaec_hq_cash_reviews
for each row execute function public.kaec_hq_cash_review_immutable();
