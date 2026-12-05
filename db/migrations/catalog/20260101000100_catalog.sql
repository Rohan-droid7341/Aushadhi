-- Owner: Anjali (P1 / catalog, stores, authorization baseline)
create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;

create table public.medicines (
  id uuid primary key default gen_random_uuid(), brand text not null,
  generic_name text not null, composition jsonb not null check (jsonb_typeof(composition) = 'array'),
  salt_key text not null, strength text not null, form text not null, pack_size text not null,
  manufacturer text not null, rx_required boolean not null default true, schedule text,
  mrp numeric(12,2) not null check (mrp >= 0), category text not null,
  barcode text unique, image_url text, is_jan_aushadhi boolean not null default false,
  search_tsv tsvector generated always as
    (to_tsvector('simple', brand || ' ' || generic_name || ' ' || strength)) stored
);
create index medicines_search on public.medicines using gin(search_tsv);
create index medicines_brand on public.medicines using gin(brand extensions.gin_trgm_ops);
create index medicines_salt on public.medicines(salt_key, form);
create table public.stores (
  id uuid primary key default gen_random_uuid(), owner_id uuid references auth.users(id),
  name text not null, address text not null, city text not null default 'Lucknow',
  pincode text not null, phone text not null, hours jsonb not null default '{}',
  geog extensions.geography(Point,4326) not null, pharmacist_name text,
  verified boolean not null default false, badges text[] not null default '{}',
  source text not null check (source in ('shop_signup','osm','demo'))
);
create index stores_geog on public.stores using gist(geog);
create index stores_owner on public.stores(owner_id);
create table public.store_private (
  store_id uuid primary key references public.stores(id), licence_no text not null, gstin text
);
create table public.reference_prices (
  id uuid primary key default gen_random_uuid(), salt_key text not null,
  ceiling_price numeric(12,2) not null check(ceiling_price >= 0),
  source text not null, as_of date not null
);
create function public.is_admin() returns boolean language sql stable security definer
set search_path = '' as $$
  select coalesce(auth.jwt()->'app_metadata'->>'role' = 'admin', false)
$$;
create function public.owns_store(s uuid) returns boolean language sql stable security definer
set search_path = '' as $$
  select public.is_admin() or exists(select 1 from public.stores where id=s and owner_id=auth.uid())
$$;
create function public.onboard_store(
  name text, address text, pincode text, phone text, lat double precision, lng double precision,
  pharmacist_name text, licence_no text, gstin text default null, hours jsonb default '{}'
) returns uuid language plpgsql security definer set search_path = '' as $$
declare sid uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if lat not between -90 and 90 or lng not between -180 and 180 or length(trim(licence_no))=0
    then raise exception 'Invalid store profile'; end if;
  insert into public.stores(owner_id,name,address,pincode,phone,geog,pharmacist_name,source,hours)
  values(auth.uid(),name,address,pincode,phone,
    extensions.st_setsrid(extensions.st_makepoint(lng,lat),4326)::extensions.geography,
    pharmacist_name,'shop_signup',hours) returning id into sid;
  insert into public.store_private values(sid,licence_no,gstin);
  return sid;
end $$;
