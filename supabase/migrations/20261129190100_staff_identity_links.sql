-- Stable pair-scoped identity links, only between verified existing active staff.
create table public.khpos_staff_identity_links (school_id uuid not null references public.organisations(id),workspace_id uuid not null,
 remote_id uuid not null, local_id uuid not null, verified_email text not null,
 linked_at timestamptz not null default now(), primary key(school_id,workspace_id,remote_id),unique(school_id,workspace_id,local_id));
alter table public.khpos_staff_identity_links enable row level security;
revoke all on public.khpos_staff_identity_links from public,anon,authenticated,service_role;
create function public.khpos_staff_link_server(p_actor uuid,p_school uuid,p_workspace uuid,p_rows jsonb) returns jsonb language plpgsql security definer set search_path='' as $$
declare item jsonb; v_local_id uuid; v_remote_id uuid; em text; linked integer:=0; review integer:=0; ctx jsonb;
begin
 ctx:=public.khpos_staff_share_server(p_actor,p_school,null); if (ctx->>'workspace')::uuid is distinct from p_workspace then raise exception 'Pairing changed.' using errcode='42501'; end if;
 if jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows)>50 then raise exception 'Invalid staff page.'; end if;
 for item in select value from jsonb_array_elements(p_rows) loop
 begin
 v_remote_id:=(item->>'id')::uuid; em:=lower(btrim(item->>'email')); v_local_id:=null;
 select s.id into v_local_id from public.khpos_ops_staff s join auth.users u on u.id=s.user_id join public.organisation_memberships m on m.organisation_id=s.organisation_id and m.user_id=u.id and m.status='active' where s.organisation_id=p_school and s.status='active' and u.email_confirmed_at is not null and lower(u.email)=em and lower(s.account_email)=em;
 if v_local_id is null or v_remote_id is null then review:=review+1; continue; end if;
 insert into public.khpos_staff_identity_links(school_id,workspace_id,remote_id,local_id,verified_email) values(p_school,p_workspace,v_remote_id,v_local_id,em) on conflict(school_id,workspace_id,remote_id) do update set verified_email=excluded.verified_email where khpos_staff_identity_links.local_id=excluded.local_id;
 if found then linked:=linked+1; else review:=review+1; end if;
 exception when unique_violation or invalid_text_representation then review:=review+1;
 end;
 end loop;
 return jsonb_build_object('linked',linked,'review',review);
end $$;
revoke all on function public.khpos_staff_link_server(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_staff_link_server(uuid,uuid,uuid,jsonb) to service_role;
