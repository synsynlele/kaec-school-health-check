-- Existing admissions journeys may use a registered parent, but new prospects can still enquire.
alter table public.khpos_ops_parent_journeys add column parent_id uuid references public.khpos_family_parents(id);
create index khpos_parent_journey_parent on public.khpos_ops_parent_journeys(parent_id);
create function khpos_private.attach_family_parent_journey() returns trigger language plpgsql security definer set search_path='' as $$
declare p public.khpos_family_parents;
begin
 if new.parent_reference like 'registry:%' then
 select * into p from public.khpos_family_parents where id=substring(new.parent_reference from 10)::uuid and organisation_id=new.organisation_id and campus_id=new.campus_id and active;
 if not found then raise exception 'Choose an active registered parent in this campus.'; end if;
 new.parent_id:=p.id; new.parent_reference:=p.display_name;
 end if;
 return new;
end $$;
revoke all on function khpos_private.attach_family_parent_journey() from public,anon,authenticated;
create trigger attach_family_parent_journey before insert on public.khpos_ops_parent_journeys for each row execute function khpos_private.attach_family_parent_journey();
