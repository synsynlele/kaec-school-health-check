-- Waive staff acknowledgement for this publication batch only.
create table if not exists khpos_private.policy_staff_acknowledgement_waivers (
  policy_version_id uuid primary key references public.khpos_ops_policy_versions(id) on delete cascade,
  reason text not null
);

insert into khpos_private.policy_staff_acknowledgement_waivers (policy_version_id, reason)
select v.id, 'KNS handbook rollout: staff acknowledgement waived for this version'
from public.khpos_ops_policy_versions v
join public.khpos_ops_policies p on p.id = v.policy_id
join public.organisations o on o.id = p.organisation_id
where o.name = 'KAEC Nigerian Schools'
  and v.approved_at = timestamptz '2026-12-02 23:37:38.374967+00'
on conflict (policy_version_id) do nothing;

create or replace function khpos_private.policy_staff_acknowledgement_waived(p_version uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists(
    select 1 from khpos_private.policy_staff_acknowledgement_waivers
    where policy_version_id = p_version
  );
$$;
revoke all on function khpos_private.policy_staff_acknowledgement_waived(uuid) from public, anon, authenticated;

-- Apply narrow changes to the installed functions without replacing earlier fixes.
create function pg_temp.patch_policy_function(p_function regprocedure, p_before text, p_after text)
returns void language plpgsql as $$
declare source text := pg_get_functiondef(p_function);
begin
  if strpos(source, p_after) > 0 then return; end if;
  if strpos(source, p_before) = 0 then
    raise exception 'Policy waiver patch could not match %', p_function;
  end if;
  execute replace(source, p_before, p_after);
end;
$$;

select pg_temp.patch_policy_function('public.khpos_ops_get_library_server(uuid,uuid)',
$before$    and not exists (
      select 1 from public.khpos_ops_policy_acknowledgements pa$before$,
$after$    and not khpos_private.policy_staff_acknowledgement_waived(pv.id)
    and not exists (
      select 1 from public.khpos_ops_policy_acknowledgements pa$after$);

select pg_temp.patch_policy_function('public.khpos_ops_get_library_server(uuid,uuid)',
$before$        'acknowledgementRequired',exists($before$,
$after$        'canAcknowledge',not khpos_private.policy_staff_acknowledgement_waived(pv.id),
        'acknowledgementRequired',not khpos_private.policy_staff_acknowledgement_waived(pv.id) and exists($after$);

select pg_temp.patch_policy_function('public.khpos_policy_alerts_server(uuid,uuid,date)',
$before$from active_policies p where exists($before$,
$after$from active_policies p where not khpos_private.policy_staff_acknowledgement_waived(p.version_id) and exists($after$);

select pg_temp.patch_policy_function('public.khpos_ops_acknowledge_policy_server(uuid,uuid,uuid)',
$before$  if v_membership_role in ('executive','transformation_lead') then$before$,
$after$  if khpos_private.policy_staff_acknowledgement_waived(p_policy_version_id) then
    raise exception 'Staff acknowledgement is waived for this policy version.';
  end if;

  if v_membership_role in ('executive','transformation_lead') then$after$);

select pg_temp.patch_policy_function('khpos_private.ops_position_blockers(uuid)',
$before$join public.khpos_ops_policy_acknowledgements ack on ack.policy_version_id=v.id
       and ack.organisation_id=pos.organisation_id and ack.user_id=staff.user_id
     where p.organisation_id$before$,
$after$left join public.khpos_ops_policy_acknowledgements ack on ack.policy_version_id=v.id
       and ack.organisation_id=pos.organisation_id and ack.user_id=staff.user_id
     where (ack.policy_version_id is not null or khpos_private.policy_staff_acknowledgement_waived(v.id)) and p.organisation_id$after$);

select pg_temp.patch_policy_function('public.khpos_ops_assignment_action_server(uuid,uuid,uuid,uuid,text,jsonb)',
$before$join public.khpos_ops_policy_acknowledgements ack on ack.policy_version_id=v.id and ack.organisation_id=p_org and ack.user_id=st.user_id where p.organisation_id$before$,
$after$left join public.khpos_ops_policy_acknowledgements ack on ack.policy_version_id=v.id and ack.organisation_id=p_org and ack.user_id=st.user_id where (ack.policy_version_id is not null or khpos_private.policy_staff_acknowledgement_waived(v.id)) and p.organisation_id$after$);

select pg_temp.patch_policy_function('public.khpos_ops_get_role_positions_server(uuid,uuid,uuid)',
$before$'acknowledged',exists(select 1 from public.khpos_ops_policy_acknowledgements$before$,
$after$'acknowledgementWaived',khpos_private.policy_staff_acknowledgement_waived(v.id),'acknowledged',khpos_private.policy_staff_acknowledgement_waived(v.id) or exists(select 1 from public.khpos_ops_policy_acknowledgements$after$);

select pg_temp.patch_policy_function('public.khpos_policy_maintenance_server(uuid,uuid,text,uuid,text)',
$before$join public.khpos_ops_policy_versions v on v.policy_id=p_policy and v.status='active'
      left join public.khpos_ops_policy_acknowledgements$before$,
$after$join public.khpos_ops_policy_versions v on v.policy_id=p_policy and v.status='active' and not khpos_private.policy_staff_acknowledgement_waived(v.id)
      left join public.khpos_ops_policy_acknowledgements$after$);

