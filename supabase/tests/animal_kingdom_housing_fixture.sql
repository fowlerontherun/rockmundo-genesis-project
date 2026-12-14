-- Only for the isolated PostgreSQL service, NOT the actual project database.
create table public.cities(id uuid primary key,country text);
alter table public.profiles add column current_city_id uuid references public.cities(id);
create table public.housing_types(id uuid primary key,country text,is_active boolean);
create table public.player_properties(id uuid primary key,profile_id uuid references public.profiles(id),housing_type_id uuid references public.housing_types(id),country text,is_primary boolean,is_rented_out boolean);
create table public.rental_types(id uuid primary key);
create table public.player_rentals(id uuid primary key,profile_id uuid references public.profiles(id),rental_type_id uuid references public.rental_types(id),country text,status text,ended_at timestamptz);
insert into public.cities values ('41000000-0000-0000-0000-000000000001','UK');
update public.profiles set current_city_id='41000000-0000-0000-0000-000000000001';
insert into public.housing_types values ('42000000-0000-0000-0000-000000000001','UK',true);
insert into public.player_properties values
('43000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','42000000-0000-0000-0000-000000000001','UK',true,false),
('43000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001','42000000-0000-0000-0000-000000000001','UK',true,false);
insert into public.rental_types values ('44000000-0000-0000-0000-000000000001');
insert into public.player_rentals values ('45000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','44000000-0000-0000-0000-000000000001','UK','active',null);
