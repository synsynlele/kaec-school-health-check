-- Manual monthly remuneration register. All payments use the existing controlled finance ledger.
create table public.khpos_staff_payroll_months (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.organisations(id),
 campus_id uuid not null references public.khpos_ops_campuses(id),
 staff_id uuid not null references public.khpos_ops_staff(id),
 pay_month date not null check(extract(day from pay_month)=1),
 staff_name text not null,
 salary bigint not null check(salary between 0 and 100000000000000),
 other_pay bigint not null default 0 check(other_pay between 0 and 100000000000000),
 other_description text not null default '',
 updated_by uuid not null references auth.users(id),
 updated_at timestamptz not null default now(),
 unique(school_id,staff_id,pay_month),
 check(salary+other_pay between 1 and 100000000000000)
);
create table public.khpos_staff_payroll_payments (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.organisations(id),
 payroll_id uuid not null references public.khpos_staff_payroll_months(id),
 command_key uuid not null,
 reference text not null,
 amount bigint not null check(amount between 1 and 100000000000000),
 paid_on date not null,
 actor_id uuid not null references auth.users(id),
 input jsonb not null,
 created_at timestamptz not null default now(),
 unique(school_id,command_key),
 unique(school_id,reference)
);
create table public.khpos_staff_payroll_audit (
 id uuid primary key default gen_random_uuid(),
 school_id uuid not null references public.organisations(id),
 payroll_id uuid not null references public.khpos_staff_payroll_months(id),
 actor_id uuid not null references auth.users(id),
 before_record jsonb,
 after_record jsonb not null,
 created_at timestamptz not null default now()
);
alter table public.khpos_staff_payroll_months enable row level security;
alter table public.khpos_staff_payroll_payments enable row level security;
alter table public.khpos_staff_payroll_audit enable row level security;
revoke all on public.khpos_staff_payroll_months,public.khpos_staff_payroll_payments,public.khpos_staff_payroll_audit from public,anon,authenticated,service_role;
create index on public.khpos_staff_payroll_months(school_id,campus_id,pay_month);
create index on public.khpos_staff_payroll_payments(payroll_id);
create unique index khpos_payroll_actual_reference on public.khpos_staff_payroll_payments(school_id,payroll_id,lower(btrim(input->>'reference')));

create or replace function khpos_private.payroll_payment_status(p_school uuid,p_reference text,p_key uuid)
returns text language sql stable set search_path='' as $$
 select case when exists(select 1 from public.khpos_finance_entries e where e.school_id=p_school and e.reference=p_reference and e.kind='expense' and not exists(select 1 from public.khpos_finance_entries reversal where reversal.original_id=e.id and reversal.kind='reverse')) then 'posted'
 when exists(select 1 from public.khpos_finance_requests r where r.school_id=p_school and r.request_key=p_key and r.status='pending') then 'pending'
 when exists(select 1 from public.khpos_finance_entries e where e.school_id=p_school and e.reference=p_reference and e.kind='expense') then 'reversed'
 else 'returned' end
$$;
revoke all on function khpos_private.payroll_payment_status(uuid,text,uuid) from public,anon,authenticated,service_role;

create or replace function public.khpos_finance_payroll_server(p_actor uuid,p_school uuid,p_campus uuid,p_action text,p_input jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare m date:=nullif(p_input->>'month','')::date;
 today date:=(now() at time zone 'Africa/Lagos')::date;
 staff uuid:=nullif(p_input->>'staff','')::uuid;
 pay_id uuid:=nullif(p_input->>'payroll','')::uuid;
 command uuid:=nullif(p_input->>'key','')::uuid;
 salary_value bigint; other_value bigint; amount_value bigint; reserved bigint;
 row_before public.khpos_staff_payroll_months; row_after public.khpos_staff_payroll_months;
 previous public.khpos_staff_payroll_payments; employee public.khpos_ops_staff;
 ledger_result jsonb; reference_value text; result jsonb;
 offset_value integer:=greatest(0,least(coalesce((p_input->>'offset')::int,0),100000));
begin
 if p_campus is null then raise exception 'Choose a campus.' using errcode='22023'; end if;
 perform khpos_private.finance_scope(p_actor,p_school,p_campus);
 if m is null or extract(day from m)<>1 or m>date_trunc('month',today)::date then raise exception 'Choose a current or previous salary month.' using errcode='22023'; end if;
 if p_action='list' then
  with roster as (
    select s.id as staff_id,s.display_name as name from public.khpos_ops_staff s
    where s.organisation_id=p_school and s.campus_id=p_campus and s.status in ('ready','active') and s.start_date<= (m+interval '1 month' - interval '1 day')::date
      and not exists(select 1 from public.khpos_staff_payroll_months other where other.school_id=p_school and other.staff_id=s.id and other.pay_month=m and other.campus_id<>p_campus)
    union
    select r.staff_id,r.staff_name from public.khpos_staff_payroll_months r where r.school_id=p_school and r.campus_id=p_campus and r.pay_month=m
  ), rows as (
    select coalesce(r.staff_name,max(roster.name)) as name,roster.staff_id,r.id,r.salary,r.other_pay,r.other_description,
     coalesce((select sum(p.amount) from public.khpos_staff_payroll_payments p where p.payroll_id=r.id and khpos_private.payroll_payment_status(p_school,p.reference,p.command_key)='posted'),0) as paid,
     coalesce((select sum(p.amount) from public.khpos_staff_payroll_payments p where p.payroll_id=r.id and khpos_private.payroll_payment_status(p_school,p.reference,p.command_key)='pending'),0) as pending,
     coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'amount',p.amount,'date',p.paid_on,'reference',p.input->>'reference','status',khpos_private.payroll_payment_status(p_school,p.reference,p.command_key)) order by p.created_at desc) from public.khpos_staff_payroll_payments p where p.payroll_id=r.id),'[]') as payments
    from roster left join public.khpos_staff_payroll_months r on r.school_id=p_school and r.campus_id=p_campus and r.pay_month=m and r.staff_id=roster.staff_id
    group by roster.staff_id,r.id,r.staff_name,r.salary,r.other_pay,r.other_description order by coalesce(r.staff_name,max(roster.name)),roster.staff_id offset offset_value limit 51
  ) select coalesce(jsonb_agg(to_jsonb(rows)),'[]') into result from rows;
  return result;
 end if;
 if p_action='save' then
   if staff is null or p_input->>'salary' is null or p_input->>'salary' !~ '^[0-9]{1,15}$' or coalesce(p_input->>'otherPay','0') !~ '^[0-9]{1,15}$' then raise exception 'Enter salary and other payments in kobo.' using errcode='22023'; end if;
   salary_value:=(p_input->>'salary')::bigint; other_value:=coalesce((p_input->>'otherPay')::bigint,0);
   if salary_value+other_value not between 1 and 100000000000000 or (other_value>0 and length(btrim(coalesce(p_input->>'otherDescription','')))<3) then raise exception 'Enter a valid amount and describe any other payment.' using errcode='22023'; end if;
   select * into row_before from public.khpos_staff_payroll_months r where r.school_id=p_school and r.staff_id=staff and r.pay_month=m for update;
   if row_before.id is not null and row_before.campus_id<>p_campus then raise exception 'This staff member already has a record at another campus for this month.' using errcode='22023'; end if;
   if row_before.id is not null and exists(select 1 from public.khpos_staff_payroll_payments p where p.payroll_id=row_before.id and khpos_private.payroll_payment_status(p_school,p.reference,p.command_key) in ('posted','pending')) then raise exception 'A paid or pending salary record cannot be edited. Resolve the payment first.' using errcode='22023'; end if;
   select * into employee from public.khpos_ops_staff s where s.id=staff and s.organisation_id=p_school and (row_before.id is not null or (s.campus_id=p_campus and s.status in ('ready','active') and s.start_date<=(m+interval '1 month' - interval '1 day')::date));
   if not found then raise exception 'Choose a staff member in this campus.' using errcode='22023'; end if;
   if row_before.id is null then
     insert into public.khpos_staff_payroll_months(school_id,campus_id,staff_id,pay_month,staff_name,salary,other_pay,other_description,updated_by)
     values(p_school,p_campus,staff,m,employee.display_name,salary_value,other_value,left(btrim(coalesce(p_input->>'otherDescription','')),240),p_actor) returning * into row_after;
   else
     update public.khpos_staff_payroll_months set salary=salary_value,other_pay=other_value,other_description=left(btrim(coalesce(p_input->>'otherDescription','')),240),updated_by=p_actor,updated_at=now()
     where id=row_before.id returning * into row_after;
   end if;
   insert into public.khpos_staff_payroll_audit(school_id,payroll_id,actor_id,before_record,after_record) values(p_school,row_after.id,p_actor,case when row_before.id is not null then to_jsonb(row_before) end,to_jsonb(row_after));
   return jsonb_build_object('id',row_after.id);
 elsif p_action='pay' then
   if command is null or pay_id is null or p_input->>'confirmed' is distinct from 'yes' or length(btrim(coalesce(p_input->>'reference',''))) not between 1 and 160 then raise exception 'Confirm the actual payment and enter its reference.' using errcode='22023'; end if;
   select * into row_after from public.khpos_staff_payroll_months r where r.id=pay_id and r.school_id=p_school and r.campus_id=p_campus and r.pay_month=m for update;
   if not found then raise exception 'Choose a saved monthly salary record.' using errcode='22023'; end if;
   select * into previous from public.khpos_staff_payroll_payments p where p.school_id=p_school and p.command_key=command;
   if found then
     if previous.actor_id<>p_actor or previous.payroll_id<>pay_id or previous.input<>p_input then raise exception 'This payment reference is already in use.' using errcode='22023'; end if;
     return jsonb_build_object('id',previous.id,'pending',khpos_private.payroll_payment_status(p_school,previous.reference,previous.command_key)='pending');
   end if;
   amount_value:=khpos_private.finance_amount(p_input->>'amount');
   select coalesce(sum(p.amount),0) into reserved from public.khpos_staff_payroll_payments p where p.payroll_id=pay_id and khpos_private.payroll_payment_status(p_school,p.reference,p.command_key) in ('posted','pending');
   if amount_value>row_after.salary+row_after.other_pay-reserved then raise exception 'Payment exceeds the outstanding salary and other payments.' using errcode='22023'; end if;
   reference_value:='PAYROLL-'||command::text;
   ledger_result:=public.khpos_finance_ledger_server(p_actor,p_school,p_campus,'post',jsonb_build_object(
    'period',p_input->>'period','key',command,'kind','expense','amount',amount_value::text,'account',p_input->>'account','date',p_input->>'date','reference',reference_value,
    'category','Staff salaries','department','Staff remuneration','note','Staff remuneration for '||to_char(m,'YYYY-MM')||'; payment reference: '||left(btrim(p_input->>'reference'),160)));
   insert into public.khpos_staff_payroll_payments(school_id,payroll_id,command_key,reference,amount,paid_on,actor_id,input)
   values(p_school,pay_id,command,reference_value,amount_value,(p_input->>'date')::date,p_actor,p_input) returning * into previous;
   return jsonb_build_object('id',previous.id,'pending',coalesce((ledger_result->>'pending')::boolean,false));
 end if;
 raise exception 'Choose a supported salary action.' using errcode='22023';
end $$;
revoke all on function public.khpos_finance_payroll_server(uuid,uuid,uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.khpos_finance_payroll_server(uuid,uuid,uuid,text,jsonb) to service_role;
