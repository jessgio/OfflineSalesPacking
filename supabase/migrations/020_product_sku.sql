-- Catalog SKU for marketing requests. Requesters pick from products.sku;
-- shipment exports include that SKU. Existing rows default sku to barcode.

alter table if exists products
  add column if not exists sku text;

update products
set sku = barcode
where sku is null or btrim(sku) = '';

alter table products
  alter column sku set not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'products_sku_key'
  ) then
    alter table products add constraint products_sku_key unique (sku);
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'products_sku_not_blank'
  ) then
    alter table products
      add constraint products_sku_not_blank
      check (char_length(btrim(sku)) > 0);
  end if;
end $$;

comment on column products.sku is
  'Catalog SKU shown on marketing requests and included in shipment exports. Defaults to barcode when blank.';

create or replace function public.products_default_sku()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.sku is null or btrim(new.sku) = '' then
    new.sku := new.barcode;
  else
    new.sku := btrim(new.sku);
  end if;
  return new;
end;
$$;

drop trigger if exists products_default_sku on products;

create trigger products_default_sku
  before insert or update on products
  for each row
  execute function public.products_default_sku();

revoke all on function public.products_default_sku() from public, anon, authenticated;

alter table if exists marketing_request_items
  add column if not exists sku text;

update marketing_request_items as item
set sku = product.sku
from products as product
where item.sku is null
  and nullif(btrim(item.product_barcode), '') is not null
  and (
    btrim(item.product_barcode) = product.sku
    or btrim(item.product_barcode) = product.barcode
    or btrim(item.product_barcode) = product.sociolla_sku
  );

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'marketing_request_items_sku_fkey'
  ) then
    alter table marketing_request_items
      add constraint marketing_request_items_sku_fkey
      foreign key (sku) references products (sku)
      on update cascade
      on delete restrict;
  end if;
end $$;

create index if not exists marketing_request_items_sku_idx
  on marketing_request_items (sku);

comment on column marketing_request_items.sku is
  'Catalog SKU copied from products. New requests must use a SKU that exists in products.';
