-- A proposal and its single independent screening decision are immutable.
-- No accounting entry, budget approval, equity issuance or payment is created.
create table public.kaec_hq_capital_reviews (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.kaec_hq_members(user_id),
 input jsonb not null check (jsonb_typeof(input)='object' and octet_length(input::text)<=14000),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 status text not null default 'submitted' check(status in ('submitted','advanced','deferred','declined','escalated')),
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 review_note text check(char_length(btrim(review_note)) between 15 and 1500),
 review_screen jsonb check(review_screen is null or (jsonb_typeof(review_screen)='object' and octet_length(review_screen::text)<=10000)),
 cash_review_id uuid references public.kaec_hq_cash_reviews(id),
 constraint capital_amount_valid check (input->'amount' is not null and jsonb_typeof(input->'amount')='number' and (input->>'amount')::numeric between 1 and 100000000000000 and trunc((input->>'amount')::numeric)=(input->>'amount')::numeric),
 constraint capital_owner_matches check(input->>'ownerId' is not null and input->>'ownerId'=owner_id::text),
 constraint capital_kind_decision check (
   input->>'kind' is not null and input->>'kind' in ('discretionary','essential')
   and (status='submitted' or (input->>'kind'='essential' and status='escalated')
     or (input->>'kind'='discretionary' and status in ('advanced','deferred','declined')))
 ),
 constraint capital_independent_screen check (
   (status='submitted' and reviewed_by is null and reviewed_at is null and review_note is null and review_screen is null and cash_review_id is null)
   or (status<>'submitted' and reviewed_by is not null and reviewed_by<>created_by and reviewed_by<>owner_id
     and reviewed_at is not null and review_note is not null and review_screen is not null)
 ),
 constraint capital_advance_basis check (
   status<>'advanced' or (cash_review_id is not null and review_screen->>'verdict' is not null
     and review_screen->>'verdict'='Ready for review')
 )
);
create index kaec_hq_capital_reviews_queue_idx on public.kaec_hq_capital_reviews(status,created_at desc);
alter table public.kaec_hq_capital_reviews enable row level security;
revoke all on public.kaec_hq_capital_reviews from public,anon,authenticated;
grant select,insert,update on public.kaec_hq_capital_reviews to service_role;
create function public.kaec_hq_capital_review_immutable() returns trigger
language plpgsql set search_path=pg_catalog,public as $$
begin
 if tg_op='DELETE' then raise exception 'Capital review records cannot be deleted'; end if;
 if old.status<>'submitted' or new.status='submitted' or new.input is distinct from old.input
    or new.owner_id is distinct from old.owner_id or new.id is distinct from old.id
    or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
   raise exception 'Only one independent screening decision may be recorded; submit a new proposal for corrections.';
 end if;
 if new.status='advanced' then
   if not exists(select 1 from public.kaec_hq_members m where m.user_id=new.owner_id and m.status='active')
      or not exists(select 1 from public.kaec_hq_cash_reviews c where c.id=new.cash_review_id
        and c.id=(select latest.id from public.kaec_hq_cash_reviews latest order by latest.as_of desc,latest.created_at desc,latest.id desc limit 1)
        and c.status='verified' and c.reviewed_by is not null and c.reviewed_by<>c.created_by
        and c.as_of between (now() at time zone 'Africa/Lagos')::date-7 and (now() at time zone 'Africa/Lagos')::date)
      or coalesce(new.input->'gates'->>'evidence','')<>'pass'
      or coalesce(new.input->'gates'->>'legal','')<>'pass'
      or coalesce(new.input->'gates'->>'quality','')<>'pass'
      or new.review_screen->'cash'->>'id' is distinct from new.cash_review_id::text
      or coalesce((new.review_screen->>'score')::numeric,-1)<70
      or coalesce((new.review_screen->'cash'->>'headroom')::numeric,-1)<(new.input->>'amount')::numeric then
     raise exception 'Capital screening basis changed or is not eligible; refresh and review again';
   end if;
 end if;
 return new;
end;
$$;
revoke all on function public.kaec_hq_capital_review_immutable() from public;
create trigger kaec_hq_capital_review_protect before update or delete on public.kaec_hq_capital_reviews
for each row execute function public.kaec_hq_capital_review_immutable();
