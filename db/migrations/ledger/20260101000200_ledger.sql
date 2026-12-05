-- Owner: Vinayak (P4 / append-only stock ledger and atomic billing)
create table public.batches (
  id uuid primary key default gen_random_uuid(), store_id uuid not null references public.stores,
  medicine_id uuid not null references public.medicines, batch_no text not null,
  expiry_date date not null, mrp numeric(12,2) not null check(mrp>=0),
  purchase_price numeric(12,2) not null check(purchase_price>=0),
  selling_price numeric(12,2) not null check(selling_price>=0 and selling_price<=mrp),
  unique(store_id,medicine_id,batch_no,expiry_date)
);
create table public.stock_movements (
  id uuid primary key default gen_random_uuid(), store_id uuid not null references public.stores,
  batch_id uuid not null references public.batches,
  type text not null check(type in ('purchase','sale','sale_return','purchase_return',
    'adjustment','expiry_writeoff','reservation_hold','reservation_release')),
  qty integer not null check(qty<>0), ref_id uuid, created_at timestamptz not null default now(),
  created_by uuid default auth.uid()
);
create index movements_batch on public.stock_movements(batch_id);
create table public.invoices (
  id uuid primary key default gen_random_uuid(), store_id uuid not null references public.stores,
  invoice_no bigint generated always as identity unique, customer jsonb,
  subtotal numeric(12,2) not null default 0, gst_total numeric(12,2) not null default 0,
  discount numeric(12,2) not null default 0 check(discount>=0), total numeric(12,2) not null default 0,
  payment_mode text not null check(payment_mode in ('cash','upi','card')),
  rx_details jsonb, created_at timestamptz not null default now()
);
create table public.invoice_items (
  id uuid primary key default gen_random_uuid(), invoice_id uuid not null references public.invoices,
  batch_id uuid not null references public.batches, medicine_id uuid not null references public.medicines,
  qty integer not null check(qty>0), rate numeric(12,2) not null,
  gst_pct numeric(5,2) not null default 0, line_total numeric(12,2) not null
);
create table public.deals (
  id uuid primary key default gen_random_uuid(), store_id uuid not null references public.stores,
  medicine_id uuid references public.medicines, category text, type text not null default 'percentage'
    check(type='percentage'), discount_pct numeric(5,2) not null check(discount_pct between 0 and 100),
  valid_from timestamptz not null, valid_to timestamptz not null check(valid_to>valid_from),
  check (medicine_id is not null or category is not null)
);
create table public.reservations (
  id uuid primary key default gen_random_uuid(), store_id uuid not null references public.stores,
  medicine_id uuid not null references public.medicines, qty integer not null check(qty>0),
  contact text not null, status text not null default 'pending'
    check(status in ('pending','confirmed','cancelled','expired')),
  expires_at timestamptz not null default now()+interval '15 minutes',
  created_at timestamptz not null default now()
);
create table public.store_stock (
  store_id uuid references public.stores, medicine_id uuid references public.medicines,
  qty integer not null check(qty>=0), best_price numeric(12,2), mrp numeric(12,2),
  nearest_expiry date, updated_at timestamptz not null default now(),
  primary key(store_id,medicine_id)
);
create function public.batch_qty(b uuid) returns integer language sql stable
set search_path='' as $$ select coalesce(sum(qty),0)::integer from public.stock_movements where batch_id=b $$;
create function public.lock_store(s uuid) returns void language sql set search_path='' as $$
  select pg_advisory_xact_lock(hashtextextended(s::text,0))
$$;
create function public.refresh_stock(s uuid,m uuid) returns void language plpgsql
set search_path='' as $$
begin
  insert into public.store_stock(store_id,medicine_id,qty,best_price,mrp,nearest_expiry,updated_at)
  select s,m,coalesce(sum(public.batch_qty(b.id)),0),
    min(b.selling_price) filter(where b.expiry_date>=current_date and public.batch_qty(b.id)>0),
    max(b.mrp), min(b.expiry_date) filter(where public.batch_qty(b.id)>0),now()
  from public.batches b where b.store_id=s and b.medicine_id=m
  on conflict(store_id,medicine_id) do update set qty=excluded.qty,best_price=excluded.best_price,
    mrp=excluded.mrp,nearest_expiry=excluded.nearest_expiry,updated_at=excluded.updated_at;
  -- Broadcast invalidation only: exact quantities never reach anonymous clients.
  perform realtime.send(jsonb_build_object('store_id',s,'medicine_id',m,'updated_at',now()),
    'stock_changed','availability',false);
end $$;
create function public.ledger_guard() returns trigger language plpgsql security definer
set search_path='' as $$
declare b public.batches;
begin
  if tg_op <> 'INSERT' then raise exception 'Ledger is append-only'; end if;
  select * into strict b from public.batches where id=new.batch_id for update;
  if b.store_id<>new.store_id then raise exception 'Batch/store mismatch'; end if;
  if public.batch_qty(b.id)+new.qty<0 then raise exception 'Insufficient stock'; end if;
  return new;
end $$;
create trigger ledger_guard before insert or update or delete on public.stock_movements
for each row execute function public.ledger_guard();
create function public.ledger_refresh() returns trigger language plpgsql security definer
set search_path='' as $$
begin
  perform public.refresh_stock(new.store_id,(select medicine_id from public.batches where id=new.batch_id));
  return new;
end $$;
create trigger ledger_refresh after insert on public.stock_movements
for each row execute function public.ledger_refresh();

create function public.add_stock(store_id uuid,medicine_id uuid,batch_no text,expiry date,
  qty integer,purchase_price numeric,selling_price numeric,mrp numeric)
returns uuid language plpgsql security definer set search_path='' as $$
declare b uuid;
begin
  if not public.owns_store(store_id) then raise exception 'Forbidden'; end if;
  if qty<=0 or expiry<current_date then raise exception 'Invalid quantity or expiry'; end if;
  perform public.lock_store(store_id);
  insert into public.batches as existing(store_id,medicine_id,batch_no,expiry_date,mrp,purchase_price,selling_price)
  values(store_id,medicine_id,batch_no,expiry,mrp,purchase_price,selling_price)
  on conflict on constraint batches_store_id_medicine_id_batch_no_expiry_date_key
  do update set purchase_price=excluded.purchase_price,selling_price=excluded.selling_price,mrp=excluded.mrp
  returning id into b;
  insert into public.stock_movements(store_id,batch_id,type,qty) values(store_id,b,'purchase',qty);
  return b;
end $$;
create function public.add_stock_bulk(rows jsonb) returns integer language plpgsql security definer
set search_path='' as $$
declare r jsonb; n integer=0;
begin
  if jsonb_array_length(rows)>1000 then raise exception 'Maximum 1000 rows'; end if;
  -- Stable order prevents cross-store lock inversion.
  for r in select value from jsonb_array_elements(rows) order by value->>'store_id' loop
    perform public.add_stock((r->>'store_id')::uuid,(r->>'medicine_id')::uuid,r->>'batch_no',
      (r->>'expiry')::date,(r->>'qty')::integer,(r->>'purchase_price')::numeric,
      (r->>'selling_price')::numeric,(r->>'mrp')::numeric);
    n=n+1;
  end loop;
  return n;
end $$;
create function public.adjust_stock(store_id uuid,batch_id uuid,qty integer)
returns void language plpgsql security definer set search_path='' as $$
begin
  if not public.owns_store(store_id) then raise exception 'Forbidden'; end if;
  perform public.lock_store(store_id);
  insert into public.stock_movements(store_id,batch_id,type,qty) values(store_id,batch_id,'adjustment',qty);
end $$;
create function public.set_price(store_id uuid,batch_id uuid,price numeric)
returns void language plpgsql security definer set search_path='' as $$
declare m uuid;
begin
  if not public.owns_store(store_id) then raise exception 'Forbidden'; end if;
  perform public.lock_store(store_id);
  update public.batches b set selling_price=price where b.id=batch_id and b.store_id=set_price.store_id
    returning medicine_id into m;
  if m is null then raise exception 'Batch not found'; end if;
  perform public.refresh_stock(store_id,m);
end $$;
create function public.create_deal(store_id uuid,medicine_id uuid,category text,
  discount_pct numeric,valid_from timestamptz,valid_to timestamptz)
returns uuid language plpgsql security definer set search_path='' as $$
declare d uuid;
begin
  if not public.owns_store(store_id) then raise exception 'Forbidden'; end if;
  insert into public.deals(store_id,medicine_id,category,discount_pct,valid_from,valid_to)
    values(store_id,medicine_id,category,discount_pct,valid_from,valid_to) returning id into d;
  perform realtime.send(jsonb_build_object('store_id',store_id),'deals_changed','availability',false);
  return d;
end $$;
create function public.effective_price(b public.batches) returns numeric language sql stable
set search_path='' as $$
  select round(b.selling_price * (1-coalesce(max(d.discount_pct),0)/100),2)
  from public.deals d join public.medicines m on m.id=b.medicine_id
  where d.store_id=b.store_id and (d.medicine_id=b.medicine_id or d.category=m.category)
    and now() between d.valid_from and d.valid_to
$$;
create function public.create_invoice(store_id uuid,items jsonb,payment_mode text,
  customer jsonb default null,discount numeric default 0,rx_details jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare inv uuid; item jsonb; needed integer; take integer; b public.batches;
  med uuid; amount numeric=0; rate numeric; line numeric;
begin
  if not public.owns_store(store_id) then raise exception 'Forbidden'; end if;
  if jsonb_array_length(items) not between 1 and 100 or discount<0 then raise exception 'Invalid sale'; end if;
  perform public.lock_store(store_id);
  insert into public.invoices(store_id,payment_mode,customer,discount,rx_details)
    values(store_id,payment_mode,customer,discount,rx_details) returning id into inv;
  for item in select value from jsonb_array_elements(items) loop
    med=(item->>'medicine_id')::uuid; needed=(item->>'qty')::integer;
    if needed is null or needed<=0 then raise exception 'Invalid quantity'; end if;
    if exists(select 1 from public.medicines where id=med and rx_required) and
      (coalesce(rx_details->>'verified_by','')='' or coalesce(rx_details->>'reference','')='')
      then raise exception 'Pharmacist prescription verification required'; end if;
    for b in select * from public.batches x where x.store_id=create_invoice.store_id
      and x.medicine_id=med and x.expiry_date>=current_date
      order by x.expiry_date,x.id for update loop
      take=least(needed,public.batch_qty(b.id));
      if take>0 then
        rate=public.effective_price(b); line=round(rate*take,2);
        insert into public.stock_movements(store_id,batch_id,type,qty,ref_id)
          values(store_id,b.id,'sale',-take,inv);
        insert into public.invoice_items(invoice_id,batch_id,medicine_id,qty,rate,line_total)
          values(inv,b.id,med,take,rate,line);
        amount=amount+line; needed=needed-take;
      end if;
      exit when needed=0;
    end loop;
    if needed>0 then raise exception 'Insufficient unexpired stock'; end if;
  end loop;
  if discount>amount then raise exception 'Discount exceeds subtotal'; end if;
  update public.invoices set subtotal=amount,total=amount-create_invoice.discount where id=inv;
  return (select to_jsonb(i) || jsonb_build_object('items',
    (select jsonb_agg(to_jsonb(ii)) from public.invoice_items ii where invoice_id=inv))
    from public.invoices i where id=inv);
end $$;
create function public.list_expiring(store_id uuid,days integer default 30)
returns setof public.batches language plpgsql security definer set search_path='' as $$
begin
  if not public.owns_store(store_id) then raise exception 'Forbidden'; end if;
  return query select * from public.batches b where b.store_id=list_expiring.store_id
    and b.expiry_date<=current_date+greatest(0,least(days,365)) and public.batch_qty(b.id)>0;
end $$;

create function public.reserve_item(store_id uuid,medicine_id uuid,qty integer,contact text)
returns public.reservations language plpgsql security definer set search_path='' as $$
declare r public.reservations; b public.batches; needed integer=qty; take integer;
begin
  if qty<=0 or length(contact) not between 5 and 100 then raise exception 'Invalid reservation'; end if;
  perform public.lock_store(store_id);
  insert into public.reservations(store_id,medicine_id,qty,contact)
    values(store_id,medicine_id,qty,contact) returning * into r;
  for b in select * from public.batches x where x.store_id=reserve_item.store_id
    and x.medicine_id=reserve_item.medicine_id and x.expiry_date>=current_date
    order by x.expiry_date,x.id for update loop
    take=least(needed,public.batch_qty(b.id));
    if take>0 then
      insert into public.stock_movements(store_id,batch_id,type,qty,ref_id)
        values(store_id,b.id,'reservation_hold',-take,r.id);
      needed=needed-take;
    end if;
    exit when needed=0;
  end loop;
  if needed>0 then raise exception 'Insufficient stock'; end if;
  return r;
end $$;
create function public.release_reservation(reservation_id uuid,expired boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare r public.reservations; movement public.stock_movements;
begin
  select * into strict r from public.reservations where id=reservation_id;
  if not expired and not public.owns_store(r.store_id) then raise exception 'Forbidden'; end if;
  if expired and r.expires_at>now() then raise exception 'Not expired'; end if;
  perform public.lock_store(r.store_id);
  select * into strict r from public.reservations where id=reservation_id for update;
  if r.status<>'pending' then return; end if;
  for movement in select * from public.stock_movements where ref_id=r.id and type='reservation_hold' loop
    insert into public.stock_movements(store_id,batch_id,type,qty,ref_id)
      values(r.store_id,movement.batch_id,'reservation_release',-movement.qty,r.id);
  end loop;
  update public.reservations set status=case when expired then 'expired' else 'cancelled' end where id=r.id;
end $$;
