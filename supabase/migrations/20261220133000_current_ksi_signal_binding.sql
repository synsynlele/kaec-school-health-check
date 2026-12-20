-- Never pick a snapshot by integration ID alone: reconnects reuse that ID.
-- Only the most recently accepted timestamp for the exact current binding
-- can be displayed, and old observations must not be labelled current.
create function public.khpos_current_ksi_signal_server(p_org uuid,p_workspace text,p_source timestamptz)
returns setof public.khpos_ksi_signal_snapshots
language sql stable security definer set search_path = ''
as $$
  select s.*
  from public.khpos_integrations i
  join public.khpos_ksi_signal_snapshots s
    on s.integration_id=i.id
    and s.organisation_id=i.organisation_id
    and s.external_workspace_id=i.external_tenant_id
    and s.contract_version=i.source_contract_version
    and s.source_generated_at=i.last_source_generated_at
  where i.organisation_id=p_org and i.provider='ksi' and i.status='active'
    and i.external_tenant_id=p_workspace and i.last_source_generated_at=p_source
    and i.source_contract_version='1.0'
    and s.source_generated_at >= now() - interval '14 days'
    and s.source_generated_at <= now() + interval '10 minutes'
    and s.window_end >= now() - interval '14 days';
$$;
revoke all on function public.khpos_current_ksi_signal_server(uuid,text,timestamptz) from public,anon,authenticated;
grant execute on function public.khpos_current_ksi_signal_server(uuid,text,timestamptz) to service_role;
