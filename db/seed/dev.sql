-- Owner: Anjali (P1 / explicitly labelled Lucknow demo data)
insert into public.medicines(id,brand,generic_name,composition,salt_key,strength,form,pack_size,
  manufacturer,rx_required,mrp,category,is_jan_aushadhi) values
('10000000-0000-4000-8000-000000000001','Demo Paracetamol 500','Paracetamol',
 '[{"salt":"paracetamol","strength":"500 mg"}]','paracetamol:500mg','500 mg','tablet','10 tablets','Demo catalog',false,20,'Pain relief',false),
('10000000-0000-4000-8000-000000000002','Demo Generic Paracetamol 500','Paracetamol',
 '[{"salt":"paracetamol","strength":"500 mg"}]','paracetamol:500mg','500 mg','tablet','10 tablets','Demo catalog',false,15,'Pain relief',true),
('10000000-0000-4000-8000-000000000003','Demo Amoxicillin 500','Amoxicillin',
 '[{"salt":"amoxicillin","strength":"500 mg"}]','amoxicillin:500mg','500 mg','capsule','10 capsules','Demo catalog',true,90,'Prescription',false);
insert into public.stores(id,name,address,pincode,phone,geog,source,badges) values
('20000000-0000-4000-8000-000000000001','Demo Hazratganj Pharmacy','Hazratganj, Lucknow','226001','',
 extensions.st_setsrid(extensions.st_makepoint(80.95,26.85),4326),'demo',array['Demo store']),
('20000000-0000-4000-8000-000000000002','Demo Gomti Pharmacy','Gomti Nagar, Lucknow','226010','',
 extensions.st_setsrid(extensions.st_makepoint(80.98,26.86),4326),'demo',array['Demo store']);
insert into public.batches(id,store_id,medicine_id,batch_no,expiry_date,mrp,purchase_price,selling_price)
select ('30000000-0000-4000-8000-00000000000'||x.n)::uuid,
 ('20000000-0000-4000-8000-00000000000'||x.s)::uuid,
 ('10000000-0000-4000-8000-00000000000'||x.m)::uuid,'DEMO-'||x.n,current_date+365,x.mrp,x.price*0.8,x.price
from (values(1,1,1,20,14),(2,2,1,20,12),(3,1,2,15,9),(4,1,3,90,60)) as x(n,s,m,mrp,price);
insert into public.stock_movements(store_id,batch_id,type,qty)
select store_id,id,'purchase',20 from public.batches;
