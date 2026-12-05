-- Owner: Vinayak (P4 / pickup completion and expiry release); Vaidick (P3 / scheduler caller)
create function public.expire_reservations() returns integer language plpgsql security definer
set search_path='' as $$
declare r record; n integer=0;
begin
  for r in select id from public.reservations where status='pending' and expires_at<=now()
    order by store_id,id loop
    perform public.release_reservation(r.id,true); n=n+1;
  end loop;
  return n;
end $$;
create function public.confirm_reservation(reservation_id uuid,payment_mode text,rx_details jsonb default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare r public.reservations; invoice jsonb;
begin
  select * into strict r from public.reservations where id=reservation_id;
  if not public.owns_store(r.store_id) then raise exception 'Forbidden'; end if;
  perform public.lock_store(r.store_id);
  select * into strict r from public.reservations where id=reservation_id for update;
  if r.status<>'pending' or r.expires_at<=now() then raise exception 'Reservation is not active'; end if;
  perform public.release_reservation(r.id,false);
  invoice=public.create_invoice(r.store_id,
    jsonb_build_array(jsonb_build_object('medicine_id',r.medicine_id,'qty',r.qty)),
    payment_mode,null,0,rx_details);
  update public.reservations set status='confirmed' where id=r.id;
  return invoice;
end $$;
revoke all on function public.expire_reservations(),public.confirm_reservation(uuid,text,jsonb) from public,anon,authenticated;
grant execute on function public.expire_reservations() to sasta_intel;
grant execute on function public.confirm_reservation(uuid,text,jsonb) to authenticated;
