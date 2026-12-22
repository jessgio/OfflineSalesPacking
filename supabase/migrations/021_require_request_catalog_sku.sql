-- Reject new marketing request items that are not a catalog SKU.
-- Existing rows with a null sku stay readable. Inserts and updates must
-- name a products.sku value.

create or replace function public.marketing_request_items_require_catalog_sku()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.sku is null or btrim(new.sku) = '' then
    raise exception 'Choose a product SKU from the catalog. Free-text items are not allowed.'
      using errcode = '23514';
  end if;

  new.sku := btrim(new.sku);

  if not exists (
    select 1
    from products
    where sku = new.sku
  ) then
    raise exception 'SKU "%" does not exist in the product catalog.', new.sku
      using errcode = '23503';
  end if;

  return new;
end;
$$;

drop trigger if exists marketing_request_items_require_catalog_sku on marketing_request_items;

create trigger marketing_request_items_require_catalog_sku
  before insert or update on marketing_request_items
  for each row
  execute function public.marketing_request_items_require_catalog_sku();

revoke all on function public.marketing_request_items_require_catalog_sku() from public, anon, authenticated;
