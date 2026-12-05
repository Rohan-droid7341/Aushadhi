-- Owner: Anjali (P1 / public read contracts, limited-column projections)
create type public.store_public as (store_id uuid,store_name text,address text,phone text,lat double precision,lng double precision,
  distance_km double precision,badges text[],source text,pharmacist_name text,verified boolean,is_open boolean);
create type public.price_public as (store_id uuid,store_name text,address text,phone text,lat double precision,lng double precision,
  distance_km double precision,badges text[],source text,pharmacist_name text,verified boolean,is_open boolean,
  medicine_id uuid,price numeric,mrp numeric,availability text,updated_at timestamptz,deals jsonb);
create type public.alternative_public as (medicine_id uuid,brand text,min_price numeric,is_jan_aushadhi boolean,savings_pct numeric);
create function public.nearby_stores(lat double precision,lng double precision,radius_km double precision)
returns setof public.store_public
language sql stable security definer set search_path='' as $$
  select s.id,s.name,s.address,s.phone,extensions.st_y(s.geog::extensions.geometry),
    extensions.st_x(s.geog::extensions.geometry),
    extensions.st_distance(s.geog,extensions.st_setsrid(extensions.st_makepoint($2,$1),4326)::extensions.geography)/1000,
    s.badges,s.source,s.pharmacist_name,s.verified,
    case when s.hours ? 'open' then (s.hours->>'open')::boolean else null end
  from public.stores s
  where extensions.st_dwithin(s.geog,extensions.st_setsrid(extensions.st_makepoint($2,$1),4326)::extensions.geography,
    greatest(0,least($3,100))*1000)
  order by 7,s.id
$$;
create function public.medicine_store_prices(medicine_id uuid,lat double precision,lng double precision,radius_km double precision)
returns setof public.price_public
language sql stable security definer set search_path='' as $$
  select s.*, $1, p.price,p.mrp,case when p.qty<=5 then 'low' else 'in_stock' end,ss.updated_at,
    coalesce((select jsonb_agg(jsonb_build_object('discount_pct',d.discount_pct)) from public.deals d
      join public.medicines m on m.id=$1 where d.store_id=s.store_id
      and (d.medicine_id=$1 or d.category=m.category) and now() between d.valid_from and d.valid_to),'[]')
  from public.nearby_stores($2,$3,$4) s join public.store_stock ss on ss.store_id=s.store_id and ss.medicine_id=$1
  cross join lateral (select min(public.effective_price(b)) price,max(b.mrp) mrp,
    sum(public.batch_qty(b.id)) qty from public.batches b where b.store_id=s.store_id
    and b.medicine_id=$1 and b.expiry_date>=current_date and public.batch_qty(b.id)>0) p
  where p.qty>0 order by p.price,s.distance_km
$$;
create function public.search_medicines(q text,lat double precision,lng double precision,radius_km double precision,lim integer default 30)
returns table(medicine_id uuid,brand text,generic_name text,composition jsonb,salt_key text,strength text,form text,
  pack_size text,manufacturer text,category text,mrp numeric,rx_required boolean,is_jan_aushadhi boolean,
  min_price numeric,stores_count bigint)
language sql stable security definer set search_path='' as $$
  select m.id,m.brand,m.generic_name,m.composition,m.salt_key,m.strength,m.form,m.pack_size,m.manufacturer,
    m.category,m.mrp,m.rx_required,m.is_jan_aushadhi,p.min_price,p.stores_count
  from public.medicines m cross join lateral
    (select min(price) min_price,count(*) stores_count from public.medicine_store_prices(m.id,$2,$3,$4)) p
  where $1='' or m.search_tsv @@ plainto_tsquery('simple',$1)
    or m.brand ilike '%'||$1||'%' or extensions.similarity(m.brand,$1)>0.2
    or m.barcode=$1 or m.category ilike '%'||$1||'%'
  order by extensions.similarity(m.brand,$1) desc,m.brand limit greatest(1,least($5,100))
$$;
create function public.generic_alternatives(medicine_id uuid,lat double precision,lng double precision,radius_km double precision)
returns setof public.alternative_public
language sql stable security definer set search_path='' as $$
  select m.id,m.brand,p.price,m.is_jan_aushadhi,
    round(100*(original.mrp-p.price)/nullif(original.mrp,0),2)
  from public.medicines original join public.medicines m on m.salt_key=original.salt_key and m.form=original.form
  cross join lateral(select min(price) price from public.medicine_store_prices(m.id,$2,$3,$4)) p
  where original.id=$1 and m.id<>$1 order by p.price nulls last
$$;
create function public.basket_candidates(medicine_ids uuid[],lat double precision,lng double precision,radius_km double precision)
returns table(medicine_id uuid,store_id uuid,price numeric,mrp numeric,availability text,distance_km double precision)
language sql stable security definer set search_path='' as $$
  select m,p.store_id,p.price,p.mrp,p.availability,p.distance_km
  from unnest($1) m cross join lateral public.medicine_store_prices(m,$2,$3,$4) p
$$;
create function public.store_detail(store_id uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  select jsonb_build_object('store_id',s.id,'store_name',s.name,'address',s.address,'phone',s.phone,
    'lat',extensions.st_y(s.geog::extensions.geometry),'lng',extensions.st_x(s.geog::extensions.geometry),
    'hours',s.hours,'pharmacist_name',s.pharmacist_name,'verified',s.verified,'badges',s.badges,'source',s.source)
  from public.stores s where s.id=$1
$$;
create function public.deals_near(lat double precision,lng double precision,radius_km double precision)
returns setof public.deals language sql stable security definer set search_path='' as $$
  select d.* from public.deals d join public.nearby_stores($1,$2,$3) s on s.store_id=d.store_id
  where now() between d.valid_from and d.valid_to order by d.valid_to
$$;
create function public.categories() returns table(category text,count bigint)
language sql stable security definer set search_path='' as $$
  select category,count(*) from public.medicines group by category order by category
$$;
