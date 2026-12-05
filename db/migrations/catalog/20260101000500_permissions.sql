-- Owner: Anjali (P1 / least-privilege RLS and function grants)
do $$ begin
  if not exists(select 1 from pg_roles where rolname='sasta_reader') then
    create role sasta_reader nologin;
  end if;
  if not exists(select 1 from pg_roles where rolname='sasta_intel') then
    create role sasta_intel nologin;
  end if;
end $$;
grant usage on schema public,extensions to sasta_reader,sasta_intel;
revoke all on all tables in schema public from anon,authenticated;
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function public.is_admin(), public.owns_store(uuid) to authenticated;
do $$
declare t text;
begin
  foreach t in array array['medicines','stores','store_private','reference_prices','batches',
    'stock_movements','invoices','invoice_items','deals','reservations','store_stock','medicine_info'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('create policy admin_all on public.%I to authenticated using(public.is_admin()) with check(public.is_admin())',t);
    execute format('grant select,insert,update,delete on public.%I to authenticated',t);
  end loop;
  foreach t in array array['store_private','batches','stock_movements','invoices','deals','reservations','store_stock'] loop
    execute format('create policy owner_read on public.%I for select to authenticated using(public.owns_store(store_id))',t);
  end loop;
end $$;
create policy owner_read on public.stores for select to authenticated using(owner_id=auth.uid());
create policy owner_read on public.invoice_items for select to authenticated using(
  exists(select 1 from public.invoices i where i.id=invoice_id and public.owns_store(i.store_id)));
create policy intel_catalog on public.medicines for select to sasta_reader using(true);
create policy intel_stores on public.stores for select to sasta_reader using(true);
create policy intel_stock on public.store_stock for select to sasta_reader using(true);
create policy intel_info_read on public.medicine_info for select to sasta_reader,sasta_intel using(true);
create policy intel_info_write on public.medicine_info for all to sasta_intel using(true) with check(true);
grant select on public.medicines,public.stores,public.store_stock,public.medicine_info to sasta_reader;
grant select,insert,update on public.medicine_info to sasta_intel;
grant execute on function public.reserve_item(uuid,uuid,integer,text) to sasta_intel;
grant execute on function public.release_reservation(uuid,boolean) to sasta_intel,authenticated;
grant execute on function public.onboard_store(text,text,text,text,double precision,double precision,text,text,text,jsonb),
  public.add_stock(uuid,uuid,text,date,integer,numeric,numeric,numeric),
  public.add_stock_bulk(jsonb), public.adjust_stock(uuid,uuid,integer),public.set_price(uuid,uuid,numeric),
  public.create_deal(uuid,uuid,text,numeric,timestamptz,timestamptz),
  public.create_invoice(uuid,jsonb,text,jsonb,numeric,jsonb),public.list_expiring(uuid,integer)
  to authenticated;
grant execute on function
  public.search_medicines(text,double precision,double precision,double precision,integer),
  public.medicine_store_prices(uuid,double precision,double precision,double precision),
  public.generic_alternatives(uuid,double precision,double precision,double precision),
  public.basket_candidates(uuid[],double precision,double precision,double precision),
  public.nearby_stores(double precision,double precision,double precision),
  public.store_detail(uuid),public.deals_near(double precision,double precision,double precision),
  public.categories() to anon,authenticated,sasta_reader;
-- Realtime uses public broadcast invalidations rather than exposing stock table rows.
-- Public broadcast does not require a realtime.messages SELECT policy.
