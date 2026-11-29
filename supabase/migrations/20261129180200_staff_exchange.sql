create table public.khpos_staff_shares(school_id uuid not null references public.organisations(id),workspace_id uuid not null,enabled boolean not null default false,primary key(school_id,workspace_id));
alter table public.khpos_staff_shares enable row level security;
revoke all on public.khpos_staff_shares from public,anon,authenticated;
create function public.khpos_staff_share_server(p_actor uuid,p_school uuid,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare w uuid;
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) or not khpos_private.ops_can_manage_people(p_actor,p_school)
 or exists(select 1 from public.khpos_ops_campuses c where c.organisation_id=p_school and c.status='active' and not khpos_private.family_campus_access(p_actor,p_school,c.id,true))
 then raise exception 'School-wide staff management is required.' using errcode='42501'; end if;
 select external_tenant_id::uuid into w from public.khpos_integrations where organisation_id=p_school and provider='ksi' and status='active';
 if w is null then raise exception 'Pair this school with KSI first.' using errcode='42501'; end if;
 if p_enabled is not null then insert into public.khpos_staff_shares values(p_school,w,p_enabled) on conflict(school_id,workspace_id) do update set enabled=excluded.enabled; end if;
 return jsonb_build_object('workspace',w,'enabled',coalesce((select enabled from public.khpos_staff_shares where school_id=p_school and workspace_id=w),false));
end $$;
create function public.khpos_staff_export_server(p_school uuid,p_workspace uuid,p_after uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if not public.khpos_family_pair_server(p_school,p_workspace) or not exists(select 1 from public.khpos_staff_shares s where s.school_id=p_school and s.workspace_id=p_workspace and s.enabled) then raise exception 'Staff sharing is not approved.' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from (
 select s.id,s.display_name as name,lower(u.email) as email
 from public.khpos_ops_staff s join auth.users u on u.id=s.user_id join public.organisation_memberships m on m.organisation_id=s.organisation_id and m.user_id=u.id and m.status='active'
 where s.organisation_id=p_school and s.status='active' and u.email_confirmed_at is not null and lower(u.email)=lower(s.account_email)
 and (p_after is null or s.id>p_after) order by s.id limit 50) x),'[]'::jsonb);
end $$;
revoke all on function public.khpos_staff_share_server(uuid,uuid,boolean),public.khpos_staff_export_server(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.khpos_staff_share_server(uuid,uuid,boolean),public.khpos_staff_export_server(uuid,uuid,uuid) to service_role;
