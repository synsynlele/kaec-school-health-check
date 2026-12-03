-- Explicit adoption of an untouched standard starter is a draft operation only.
create or replace function public.khpos_ops_adopt_policy_template_server(
 p_actor uuid,p_school uuid,p_policy uuid,p_input jsonb
) returns uuid language plpgsql security definer set search_path='' as $$
declare p public.khpos_ops_policies%rowtype; v public.khpos_ops_policy_versions%rowtype; result_id uuid;
begin
 if not exists(select 1 from public.organisation_memberships m join public.organisations o on o.id=m.organisation_id
   join public.khpos_ops_roles r on r.organisation_id=o.id
   join public.khpos_ops_role_assignments a on a.role_id=r.id and a.user_id=m.user_id
   where m.user_id=p_actor and m.organisation_id=p_school and m.status='active' and o.status='active'
     and o.partner_status='active' and 'khpos_core'=any(o.partner_entitlements)
     and r.status='active' and a.status='active' and r.code in ('SCHOOL_CUSTODIAN','SCHOOL_GUARDIAN','ACADEMIC_INSPECTOR','SKILL_INSPECTOR','SECTIONAL_PROMOTER'))
 then raise exception 'Active school leadership is required.' using errcode='42501'; end if;
 select * into p from public.khpos_ops_policies where id=p_policy and organisation_id=p_school and status<>'retired' and code not like '%-CUSTOM-%' for update;
 if not found then raise exception 'Template is not registered in this school.' using errcode='42501'; end if;
 if exists(select 1 from public.khpos_ops_policy_versions where policy_id=p_policy and status in ('active','in_review')) then
   raise exception 'This school has already adopted the policy. Open My School Policies.';
 end if;
 select * into v from public.khpos_ops_policy_versions where policy_id=p_policy and status='draft' for update;
 if found then
   if v.standard_release_id is null or exists(select 1 from public.khpos_ops_policy_events where policy_version_id=v.id and action in ('edited','submitted','approved','returned'))
    or exists(select 1 from public.khpos_ops_policy_sources where policy_version_id=v.id)
   then raise exception 'This policy already has an authored draft. Open My School Policies.'; end if;
   -- The inherited placeholder has not been adopted or worked on. The adopting leader becomes the real draft author.
   update public.khpos_ops_policy_versions set author_id=p_actor where id=v.id;
   result_id:=public.khpos_ops_govern_policy_server(p_actor,p_school,p_policy,'save',(p_input-'versionId'-'adoptTemplate')||jsonb_build_object('versionId',v.id));
 else
   result_id:=public.khpos_ops_govern_policy_server(p_actor,p_school,p_policy,'save',p_input-'versionId'-'adoptTemplate');
 end if;
 update public.khpos_ops_policy_events set note='Explicit adoption of KAEC master policy into school draft; independent approval still required.'
 where policy_version_id=result_id and actor_id=p_actor and action in ('drafted','edited') and created_at=now();
 return result_id;
end $$;
revoke all on function public.khpos_ops_adopt_policy_template_server(uuid,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_ops_adopt_policy_template_server(uuid,uuid,uuid,jsonb) to service_role;
