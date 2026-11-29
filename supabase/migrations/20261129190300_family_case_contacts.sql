-- Case-scoped access to the shared directory. Safeguarding never sends messages.
create function public.khpos_case_family_contacts_server(p_actor uuid,p_school uuid,p_case uuid,p_purpose text)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare learner uuid; campus uuid;
begin
 if not khpos_private.ops_hpd_has_membership(p_actor,p_school) then raise exception 'School membership required.' using errcode='42501'; end if;
 if p_purpose='progress' then
 select c.learner_id,a.campus_id into learner,campus from public.khpos_ops_learner_support_cases c
 join public.khpos_ops_learner_anchors a on a.id=c.learner_id and a.organisation_id=c.organisation_id
 where c.id=p_case and c.organisation_id=p_school and khpos_private.ops_lpi_case_visible(p_actor,p_school,c.id) and khpos_private.ops_lpi_can_coordinate(p_actor,p_school)
 and (khpos_private.family_campus_access(p_actor,p_school,a.campus_id,true) or khpos_private.learner_register_role(p_actor,p_school,a.campus_id,array['ACADEMIC_INSPECTOR']));
 elsif p_purpose='safeguarding' then
 select c.learner_id,c.campus_id into learner,campus from public.khpos_ops_safeguarding_cases c where c.id=p_case and c.organisation_id=p_school and khpos_private.ops_safeguarding_case_access(p_actor,p_school,c.id);
 else raise exception 'Unknown contact purpose.'; end if;
 if campus is null then raise exception 'Case contact access required.' using errcode='42501'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'name',p.display_name,'phone',p.phone,'email',p.email,'relationship',l.relationship,'primaryContact',l.primary_contact,'emergencyContact',l.emergency_contact) order by l.primary_contact desc,l.emergency_contact desc,p.display_name)
 from public.khpos_family_links l join public.khpos_family_parents p on p.id=l.parent_id and p.organisation_id=p_school and p.campus_id=campus and p.active
 join public.khpos_ops_learner_anchors a on a.id=l.learner_id and a.organisation_id=p_school and a.campus_id=campus and a.status='active'
 where l.organisation_id=p_school and l.learner_id=learner),'[]'::jsonb);
end $$;
revoke all on function public.khpos_case_family_contacts_server(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.khpos_case_family_contacts_server(uuid,uuid,uuid,text) to service_role;
