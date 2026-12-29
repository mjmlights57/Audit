begin;
alter table public.customers drop constraint if exists customers_customer_type_check;
alter table public.customers add constraint customers_customer_type_check check(customer_type in ('lead','prospect','customer','follow_up','awaiting_assessment','awaiting_proposal_submission','awaiting_customer_approval','awaiting_pre_approval_letter','awaiting_materials','awaiting_installation','awaiting_final_inspection','awaiting_payment','project_is_completed','inactive'));
alter table public.customers alter column customer_type set default 'awaiting_assessment';
insert into public.business_lines(code,name,active) values
('bge','BGE',true),('pepco','PEPCO',true),('ewpros_electrical','EWPros Electrical',true),('strikecheck_referrals','Strikecheck Referral',true)
on conflict(code) do update set name=excluded.name,active=true;
-- Write the header and all rows as one transaction, or roll back together.
create or replace function public.ewpros_crm_invoice(p_id uuid,p_customer uuid,p_header jsonb,p_items jsonb,p_delete boolean)
returns jsonb language plpgsql security invoker set search_path=public,pg_temp as $$
declare
  old_inv public.invoices%rowtype;
  h public.invoices%rowtype;
  saved public.invoices%rowtype;
begin
  if p_id is not null then
    select * into old_inv from public.invoices where id=p_id and customer_id=p_customer for update;
    if not found or old_inv.legacy_payload->>'source' is distinct from 'crm_proposal' then
      raise exception 'CRM invoice unavailable';
    end if;
    if old_inv.amount_paid<>0 or old_inv.status in ('paid','partial','void') or exists(select 1 from public.payments where invoice_id=p_id) then
      raise exception 'This invoice has payment history or is void and cannot be changed.';
    end if;
    if p_delete then
      delete from public.invoices where id=p_id;
      return jsonb_build_object('mode','deleted');
    end if;
  elsif p_delete then
    raise exception 'Invoice ID required';
  end if;
  select * into h from jsonb_populate_record(null::public.invoices,p_header);
  if h.customer_id is distinct from p_customer or coalesce(jsonb_array_length(p_items),0)=0 then
    raise exception 'Invalid invoice customer or items';
  end if;
  if p_id is null then
    insert into public.invoices(invoice_number,customer_id,project_id,business_line_id,proposal_id,invoice_date,due_date,subtotal,total,balance_due,notes,legacy_payload)
    values(h.invoice_number,p_customer,h.project_id,h.business_line_id,h.proposal_id,h.invoice_date,h.due_date,h.total,h.total,h.total,h.notes,h.legacy_payload) returning * into saved;
  else
    update public.invoices set invoice_number=h.invoice_number,invoice_date=h.invoice_date,due_date=h.due_date,
      subtotal=h.total,total=h.total,balance_due=h.total,notes=h.notes,updated_at=now(),
      legacy_payload=old_inv.legacy_payload||jsonb_build_object('project_title',h.legacy_payload->>'project_title')
      where id=p_id returning * into saved;
    delete from public.invoice_items where invoice_id=p_id;
  end if;
  insert into public.invoice_items(invoice_id,description,quantity,unit_price,line_total,sort_order)
  select saved.id,x->>'description',(x->>'quantity')::numeric,(x->>'unit_price')::numeric,(x->>'line_total')::numeric,n-1
  from jsonb_array_elements(p_items) with ordinality as t(x,n);
  return to_jsonb(saved);
end $$;
revoke all on function public.ewpros_crm_invoice(uuid,uuid,jsonb,jsonb,boolean) from public, anon, authenticated;
grant execute on function public.ewpros_crm_invoice(uuid,uuid,jsonb,jsonb,boolean) to service_role;
notify pgrst,'reload schema';
commit;
