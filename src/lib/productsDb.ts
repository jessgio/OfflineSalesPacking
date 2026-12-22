import { supabase } from "./supabaseClient";
import { getSupabaseErrorMessage } from "./supabaseError";
import type { CatalogProduct, RequestLineInput } from "./productSku";

export interface ProductRow {
  barcode: string;
  sku: string;
  clean_name: string;
  sociolla_sku: string | null;
  rsp: number | null;
}

const PRODUCT_SELECT = "barcode, sku, clean_name, sociolla_sku, rsp";
const PRODUCT_SELECT_LEGACY = "barcode, clean_name, sociolla_sku, rsp";

function isMissingSkuColumn(error: { message?: string; code?: string } | null): boolean {
  if (!error) return false;
  const message = `${error.message ?? ""} ${error.code ?? ""}`.toLowerCase();
  return message.includes("sku") && (message.includes("does not exist") || message.includes("42703"));
}

function quoteFilterValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function inList(values: string[]): string {
  return values.map(quoteFilterValue).join(",");
}

type RawProductRow = {
  barcode: string;
  sku?: string | null;
  clean_name: string;
  sociolla_sku?: string | null;
  rsp?: number | null;
};

export async function fetchProducts(query?: string): Promise<ProductRow[]> {
  const term = query?.trim();
  const run = (select: string, includeSku: boolean) => {
    let builder = supabase.from("products").select(select).order("clean_name");
    if (term) {
      builder = builder.or(
        includeSku
          ? `clean_name.ilike.%${term}%,barcode.ilike.%${term}%,sku.ilike.%${term}%,sociolla_sku.ilike.%${term}%`
          : `clean_name.ilike.%${term}%,barcode.ilike.%${term}%,sociolla_sku.ilike.%${term}%`
      );
    }
    return builder.limit(500);
  };

  let { data, error } = await run(PRODUCT_SELECT, true);
  if (isMissingSkuColumn(error)) {
    ({ data, error } = await run(PRODUCT_SELECT_LEGACY, false));
  }
  if (error) throw new Error(getSupabaseErrorMessage(error, "Failed to load products"));
  return ((data ?? []) as unknown as RawProductRow[]).map(normalizeProductRow);
}

export async function fetchAllProducts(): Promise<ProductRow[]> {
  const pageSize = 1000;
  const rows: ProductRow[] = [];

  for (let from = 0; ; from += pageSize) {
    const to = from + pageSize - 1;
    const run = (select: string) =>
      supabase.from("products").select(select).order("sku").order("barcode").range(from, to);

    let { data, error } = await run(PRODUCT_SELECT);
    if (isMissingSkuColumn(error)) {
      ({ data, error } = await run(PRODUCT_SELECT_LEGACY));
    }
    if (error) throw new Error(getSupabaseErrorMessage(error, "Failed to load products"));

    const page = ((data ?? []) as unknown as RawProductRow[]).map(normalizeProductRow);
    rows.push(...page);
    if (page.length < pageSize) break;
  }

  return rows;
}

export async function lookupCatalogProducts(items: RequestLineInput[]): Promise<CatalogProduct[]> {
  const codes = new Set<string>();
  const names = new Set<string>();

  for (const item of items) {
    const sku = item.sku?.trim();
    const barcode = item.product_barcode?.trim();
    const name = item.product_name.trim();
    if (sku) codes.add(sku);
    if (barcode) codes.add(barcode);
    if (name) {
      names.add(name);
      codes.add(name);
    }
  }

  const codeFilters = (includeSku: boolean) => {
    const filters: string[] = [];
    if (codes.size > 0) {
      const list = inList([...codes]);
      if (includeSku) filters.push(`sku.in.(${list})`);
      filters.push(`barcode.in.(${list})`, `sociolla_sku.in.(${list})`);
    }
    if (names.size > 0) {
      filters.push(`clean_name.in.(${inList([...names])})`);
    }
    return filters;
  };

  const filters = codeFilters(true);
  if (filters.length === 0) return [];

  let { data, error } = await supabase
    .from("products")
    .select(PRODUCT_SELECT)
    .or(filters.join(","))
    .limit(500);

  if (isMissingSkuColumn(error)) {
    const legacy = await supabase
      .from("products")
      .select(PRODUCT_SELECT_LEGACY)
      .or(codeFilters(false).join(","))
      .limit(500);
    data = legacy.data as typeof data;
    error = legacy.error;
  }

  if (error) throw new Error(getSupabaseErrorMessage(error, "Failed to look up catalog SKUs"));
  return ((data ?? []) as unknown as RawProductRow[]).map(normalizeProductRow);
}

export async function updateProductRsp(barcode: string, rsp: number | null): Promise<void> {
  const normalized =
    rsp != null && Number.isFinite(rsp) && rsp >= 0 ? Math.round(rsp) : null;

  const { error } = await supabase.from("products").update({ rsp: normalized }).eq("barcode", barcode);
  if (error) throw new Error(getSupabaseErrorMessage(error, "Failed to update RSP"));
}

export async function insertProduct(row: ProductRow): Promise<ProductRow> {
  const barcode = row.barcode.trim();
  const sku = row.sku.trim() || barcode;
  const cleanName = row.clean_name.trim();
  if (!barcode) throw new Error("Barcode is required.");
  if (!cleanName) throw new Error("Product name is required.");
  if (!sku) throw new Error("SKU is required.");

  const payload = {
    barcode,
    sku,
    clean_name: cleanName,
    sociolla_sku: row.sociolla_sku?.trim() || null,
    rsp: row.rsp != null && row.rsp >= 0 ? Math.round(row.rsp) : null,
  };

  let { data, error } = await supabase.from("products").insert(payload).select(PRODUCT_SELECT).single();
  if (isMissingSkuColumn(error)) {
    const { sku: _sku, ...legacyPayload } = payload;
    const legacy = await supabase
      .from("products")
      .insert(legacyPayload)
      .select(PRODUCT_SELECT_LEGACY)
      .single();
    data = legacy.data as typeof data;
    error = legacy.error;
  }
  if (error || !data) throw new Error(getSupabaseErrorMessage(error, "Failed to add SKU"));
  return normalizeProductRow(data as unknown as RawProductRow);
}

export async function upsertProducts(rows: ProductRow[]): Promise<{ upserted: number }> {
  if (rows.length === 0) return { upserted: 0 };

  const payload = rows.map((row) => ({
    barcode: row.barcode.trim(),
    sku: row.sku.trim() || row.barcode.trim(),
    clean_name: row.clean_name.trim(),
    sociolla_sku: row.sociolla_sku?.trim() || null,
    rsp: row.rsp != null && row.rsp >= 0 ? Math.round(row.rsp) : null,
  }));

  let { error } = await supabase.from("products").upsert(payload, { onConflict: "barcode" });
  if (isMissingSkuColumn(error)) {
    const legacyPayload = payload.map(({ sku: _sku, ...row }) => row);
    ({ error } = await supabase.from("products").upsert(legacyPayload, { onConflict: "barcode" }));
  }
  if (error) throw new Error(getSupabaseErrorMessage(error, "Failed to import products"));
  return { upserted: payload.length };
}

export async function lookupProductRspByBarcodes(
  barcodes: string[]
): Promise<Map<string, number>> {
  const unique = [...new Set(barcodes.map((b) => b.trim()).filter(Boolean))];
  const map = new Map<string, number>();
  if (unique.length === 0) return map;

  const { data, error } = await supabase
    .from("products")
    .select("barcode, rsp")
    .in("barcode", unique);

  if (error) throw new Error(getSupabaseErrorMessage(error, "Failed to look up product RSP"));

  for (const row of data ?? []) {
    if (row.rsp != null && Number(row.rsp) > 0) {
      map.set(row.barcode, Number(row.rsp));
    }
  }
  return map;
}

function normalizeProductRow(row: {
  barcode: string;
  sku?: string | null;
  clean_name: string;
  sociolla_sku?: string | null;
  rsp?: number | null;
}): ProductRow {
  return {
    barcode: row.barcode,
    sku: row.sku?.trim() || row.barcode,
    clean_name: row.clean_name,
    sociolla_sku: row.sociolla_sku ?? null,
    rsp: row.rsp != null ? Number(row.rsp) : null,
  };
}
