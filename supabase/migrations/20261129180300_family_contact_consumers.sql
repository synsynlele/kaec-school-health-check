-- Shared contact projection; no copied contact table or automatic messaging.
create function public.khpos_family_contacts_server(p_actor uuid,p_school uuid,p_campus uuid,p_learners uuid[],p_purpose text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
 if cardinality(p_learners)>2000 then raise exception 'Too many learners.'; end if;
 if p_purpose='finance' then
  perform khpos_private.finance_scope(p_actor,p_school,p_campus);
 elsif p_purpose='attendance' then
  if not khpos_private.ops_hpd_has_membership(p_actor,p_school) or not (
    khpos_private.learner_register_role(p_actor,p_school,p_campus,array['SCHOOL_GUARDIAN'])
    or khpos_private.learner_register_role(p_actor,p_school,p_campus,array['FINANCE_ADMIN_OFFICER'])) then
   return '{}'::jsonb;
  end if;
 else raise exception 'Invalid contact purpose.'; end if;
 return coalesce((select jsonb_object_agg(x.learner_id,x.contacts) from (
 select a.id as learner_id,jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'phone',p.phone,'email',p.email,'relationship',l.relationship,'primaryContact',l.primary_contact,'emergencyContact',l.emergency_contact)
 order by l.primary_contact desc,l.emergency_contact desc,p.display_name,p.id) as contacts
 from public.khpos_ops_learner_anchors a join public.khpos_family_links l on l.learner_id=a.id and l.organisation_id=p_school
 join public.khpos_family_parents p on p.id=l.parent_id and p.organisation_id=p_school and p.campus_id=p_campus and p.active
 where a.organisation_id=p_school and a.campus_id=p_campus and a.id=any(p_learners) and a.status='active'
 group by a.id) x),'{}'::jsonb);
end $$;
revoke all on function public.khpos_family_contacts_server(uuid,uuid,uuid,uuid[],text) from public,anon,authenticated;
grant execute on function public.khpos_family_contacts_server(uuid,uuid,uuid,uuid[],text) to service_role;
