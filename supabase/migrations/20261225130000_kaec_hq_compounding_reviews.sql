-- Corporate management evidence; no payments, accounting entries, campus activation or shares.
create table public.kaec_hq_compounding_reviews (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('budget','renewal','investment','portfolio','growth','candidate','independence')),
 subject text not null check(length(subject) between 2 and 160),
 owner_id uuid not null references public.kaec_hq_members(user_id),
 input jsonb not null check(jsonb_typeof(input)='object' and octet_length(input::text)<=18000),
 due_on date,
 linked_capital_id uuid references public.kaec_hq_capital_reviews(id),
 linked_campus_id uuid references public.kaec_hq_kns_portfolios(id),
 created_by uuid not null references auth.users(id),
 created_at timestamptz not null default now(),
 status text not null default 'submitted' check(status in ('submitted','verified','returned')),
 reviewed_by uuid references auth.users(id),
 reviewed_at timestamptz,
 review_note text check(length(btrim(review_note)) between 15 and 1500),
 check((status='submitted' and reviewed_by is null and reviewed_at is null and review_note is null)
   or(status in ('verified','returned') and reviewed_by is not null and reviewed_by<>created_by and reviewed_by<>owner_id and reviewed_at is not null and review_note is not null)),
 check((kind='investment' and linked_capital_id is not null and input->>'proposal' is not null and input->>'proposal'=linked_capital_id::text)
   or(kind<>'investment' and linked_capital_id is null)),
 check((kind='independence' and linked_campus_id is not null and input->>'campus' is not null and input->>'campus'=linked_campus_id::text)
   or(kind<>'independence' and linked_campus_id is null)),
 check(case kind
   when 'budget' then subject=concat(input->>'month',':',input->>'centre') and input->>'month' is not null and input->>'centre' is not null
   when 'investment' then subject=concat(input->>'month',':',linked_capital_id::text) and input->>'month' is not null
   when 'portfolio' then subject=concat(input->>'month',':',input->>'unit') and input->>'month' is not null and input->>'unit' is not null
   when 'growth' then subject=concat(input->>'month',':',input->>'unit') and input->>'month' is not null and input->>'unit' is not null
   when 'independence' then subject=concat(linked_campus_id::text,':',input->>'year') and input->>'year' in ('1','2','3') and input->>'year' is not null
   else input->>'reference' is not null and subject=lower(input->>'reference') end),
 check(kind<>'independence' or (
   coalesce((input->>'prior')::numeric,-1)>=0 and coalesce((input->>'proposed')::numeric,-1)>=0
   and (input->>'prior')::numeric+(input->>'proposed')::numeric<=2000))
);
-- One pending version per subject; a verified monthly budget is a frozen baseline.
create unique index kaec_hq_compounding_pending on public.kaec_hq_compounding_reviews(kind,subject) where status='submitted';
create unique index kaec_hq_compounding_budget_baseline on public.kaec_hq_compounding_reviews(subject) where kind='budget' and status in ('submitted','verified');
create index kaec_hq_compounding_current_idx on public.kaec_hq_compounding_reviews(kind,subject,created_at desc,id desc);
alter table public.kaec_hq_compounding_reviews enable row level security;
revoke all on public.kaec_hq_compounding_reviews from public,anon,authenticated,service_role;
grant select,insert,update on public.kaec_hq_compounding_reviews to service_role;
create function public.kaec_hq_compounding_protect() returns trigger language plpgsql set search_path=pg_catalog,public as $$
begin
 if tg_op='DELETE' then raise exception 'Review history cannot be deleted'; end if;
 if tg_op='INSERT' then
   if new.status<>'submitted' then raise exception 'Submit before independent verification'; end if;
 else
   if old.status<>'submitted' or new.status not in ('verified','returned')
      or new.id is distinct from old.id or new.kind is distinct from old.kind or new.subject is distinct from old.subject
      or new.owner_id is distinct from old.owner_id or new.input is distinct from old.input or new.due_on is distinct from old.due_on
      or new.linked_capital_id is distinct from old.linked_capital_id or new.linked_campus_id is distinct from old.linked_campus_id
      or new.created_by is distinct from old.created_by or new.created_at is distinct from old.created_at then
     raise exception 'Only one independent review may be recorded';
   end if;
 end if;
 if new.status in ('submitted','verified') then
   if not exists(select 1 from public.kaec_hq_members m where m.user_id=new.owner_id and m.status='active') then raise exception 'Active owner required'; end if;
   if new.kind='investment' and not exists(select 1 from public.kaec_hq_capital_reviews c where c.id=new.linked_capital_id and c.status='advanced') then raise exception 'Advanced capital proposal required'; end if;
   if new.kind='independence' and not exists(select 1 from public.kaec_hq_kns_portfolios p where p.id=new.linked_campus_id and p.active) then raise exception 'Active registered campus required'; end if;
 end if;
 return new;
end;
$$;
revoke all on function public.kaec_hq_compounding_protect() from public,anon,authenticated;
create trigger kaec_hq_compounding_protect before insert or update or delete on public.kaec_hq_compounding_reviews for each row execute function public.kaec_hq_compounding_protect();
create view public.kaec_hq_compounding_current with (security_invoker=true) as
 select distinct on (kind,subject) * from public.kaec_hq_compounding_reviews
 order by kind,subject,created_at desc,id desc;
revoke all on public.kaec_hq_compounding_current from public,anon,authenticated,service_role;
grant select on public.kaec_hq_compounding_current to service_role;
