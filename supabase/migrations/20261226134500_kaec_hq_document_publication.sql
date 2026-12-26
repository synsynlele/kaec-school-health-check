-- Distinguish internal reference publication from evidence-based completion.
-- Only known seed documents and explicit reference types in draft/submitted state
-- are reclassified. No approvals, payments, appointments or verified outcomes are inferred.
alter table public.kaec_hq_records
  add column if not exists workflow_kind text not null default 'execution',
  add column if not exists published_by uuid references auth.users(id),
  add column if not exists published_at timestamptz,
  add column if not exists publication_note text not null default '';

-- The existing audit row requires a human identity. Retain the previous
-- attribution, explicitly label the automated classification as not an approval.
create or replace function public.kaec_hq_audit_record_change()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  insert into public.kaec_hq_audit_events
    (record_id,actor_user_id,action,summary,before_state,after_state)
  values (new.id,new.updated_by,
    case when tg_op='INSERT' then 'create'
         when old.workflow_kind is distinct from new.workflow_kind then 'library_classification_migration'
         when new.published_at is not null and old.published_at is distinct from new.published_at then 'publish_internal_guidance'
         when old.published_at is not null and new.published_at is null then 'reopen_guidance'
         else 'update' end,
    case when tg_op='UPDATE' and old.workflow_kind is distinct from new.workflow_kind
         then 'Automated library classification; prior attribution retained, not a human approval'
         else new.module || ':' || new.record_type end,
    case when tg_op='UPDATE' then to_jsonb(old) else null end,to_jsonb(new));
  return new;
end;
$$;

-- Legacy library titles are matched exactly, not by vague keywords or generated IDs.
-- The initiative HQ-P03 and every HQ-Wxx operational setup remain execution records.
update public.kaec_hq_records
set workflow_kind = case when title in (
  '[HQ-L03] Delegation, Backup & Founder-Dependence Reduction',
  '[HQ-L04] Onboarding, Performance & Exit',
  '[HQ-P01] School Health Check to Partnership Qualification',
  '[HQ-P04] Partner Supervision, Renewal & Quality Protection',
  '[HQ-F02] Cash, Receivables, Obligations & Investor Reporting',
  '[HQ-R01] Product Priorities & Evidence-Led Roadmap',
  '[HQ-R02] QA, Production Release & Incident Gate',
  '[HQ-R03] Feedback, Adoption & User Support Loop'
) or record_type in ('process','procedure','sop','manual') and module <> 'governance' then 'process' else 'governance' end, updated_at=now()
where workflow_kind='execution' and status in ('draft','in_review')
  and amount is null and cadence='once' and reviewed_by is null and reviewed_at is null
  and (
    record_type in ('constitution','policy','playbook','authority','process','procedure','sop','manual')
    or (module='people' and title in (
      '[HQ-L01] Leadership Council Roles & Accountabilities',
      '[HQ-L02] Appointment, Acceptance & Multiple-Role Control',
      '[HQ-L03] Delegation, Backup & Founder-Dependence Reduction',
      '[HQ-L04] Onboarding, Performance & Exit'))
    or (module='finance' and title in (
      '[HQ-F01] Budget, Spend Request & Approval Control',
      '[HQ-F02] Cash, Receivables, Obligations & Investor Reporting',
      '[HQ-F03] Pricing, Partnership Margin & Expansion Gate'))
    or (module='partnerships' and title in (
      '[HQ-P01] School Health Check to Partnership Qualification',
      '[HQ-P02] KHP-OS Supervision & Management Agreement',
      '[HQ-P04] Partner Supervision, Renewal & Quality Protection'))
    or (module='products' and title in (
      '[HQ-R01] Product Priorities & Evidence-Led Roadmap',
      '[HQ-R02] QA, Production Release & Incident Gate',
      '[HQ-R03] Feedback, Adoption & User Support Loop'))
  );

alter table public.kaec_hq_records
  add constraint kaec_hq_workflow_kind_valid check (workflow_kind in ('execution','governance','process')),
  add constraint kaec_hq_publication_note_length check(char_length(publication_note)<=2000),
  add constraint kaec_hq_reference_publication_valid check (
    (workflow_kind='execution' and published_by is null and published_at is null and publication_note='')
    or (workflow_kind <> 'execution' and amount is null and cadence='once'
      and series_root_id is null and previous_cycle_id is null and status <> 'completed'
      and ((status='active' and published_by is not null and published_at is not null and char_length(btrim(publication_note))>=12)
        or (status<>'active' and published_by is null and published_at is null and publication_note='')))
  );
comment on column public.kaec_hq_records.workflow_kind is 'Execution requires evidence; governance/process records are internal reference documents, not operational completions.';
comment on column public.kaec_hq_records.published_by is 'Explicit internal adoption by authorised publisher. Not a legal, payment, appointment or independent completion approval.';

-- A work item cannot be recategorised to bypass verification, even by an older API.
create or replace function public.kaec_hq_protect_workflow_kind()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  if new.workflow_kind is distinct from old.workflow_kind or new.module is distinct from old.module or new.record_type is distinct from old.record_type then
    raise exception 'Corporate workflow kind, module and type are immutable';
  end if;
  if old.workflow_kind <> 'execution' and old.status='active' and
    (new.title is distinct from old.title or new.description is distinct from old.description
      or new.record_type is distinct from old.record_type or new.module is distinct from old.module
      or new.owner_user_id is distinct from old.owner_user_id or new.backup_user_id is distinct from old.backup_user_id
      or new.priority is distinct from old.priority or new.due_on is distinct from old.due_on) then
    raise exception 'Published guidance must be returned to draft before revision';
  end if;
  return new;
end;
$$;
create trigger kaec_hq_protect_workflow_kind before update on public.kaec_hq_records
for each row execute function public.kaec_hq_protect_workflow_kind();
revoke all on function public.kaec_hq_protect_workflow_kind() from public,anon,authenticated;
