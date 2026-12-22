export interface CatalogProduct {
  barcode: string;
  sku: string;
  clean_name: string;
  sociolla_sku?: string | null;
  rsp?: number | null;
}

export interface RequestLineInput {
  product_name: string;
  product_barcode?: string | null;
  sku?: string | null;
  qty: number;
  rsp?: number | null;
}

export interface ResolvedRequestLine {
  product_name: string;
  product_barcode: string;
  sku: string;
  qty: number;
  rsp?: number | null;
}

function uniqueProducts(products: CatalogProduct[]): CatalogProduct[] {
  const seen = new Set<string>();
  const unique: CatalogProduct[] = [];
  for (const product of products) {
    if (seen.has(product.barcode)) continue;
    seen.add(product.barcode);
    unique.push(product);
  }
  return unique;
}

function codesFor(product: CatalogProduct): string[] {
  return [product.sku, product.barcode, product.sociolla_sku ?? ""]
    .map((value) => value.trim())
    .filter(Boolean);
}

function findByCode(products: CatalogProduct[], code: string): CatalogProduct | "ambiguous" | undefined {
  const exact = uniqueProducts(
    products.filter((product) => codesFor(product).includes(code))
  );
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return "ambiguous";

  const lower = code.toLowerCase();
  const loose = uniqueProducts(
    products.filter((product) => codesFor(product).some((value) => value.toLowerCase() === lower))
  );
  if (loose.length === 1) return loose[0];
  if (loose.length > 1) return "ambiguous";
  return undefined;
}

function findByName(products: CatalogProduct[], name: string): CatalogProduct | "ambiguous" | undefined {
  const exact = uniqueProducts(products.filter((product) => product.clean_name === name));
  if (exact.length === 1) return exact[0];
  if (exact.length > 1) return "ambiguous";

  const lower = name.toLowerCase();
  const loose = uniqueProducts(
    products.filter((product) => product.clean_name.toLowerCase() === lower)
  );
  if (loose.length === 1) return loose[0];
  if (loose.length > 1) return "ambiguous";
  return undefined;
}

export function catalogCodeResolved(products: CatalogProduct[], code: string): boolean {
  return findByCode(products, code) !== undefined;
}

export function catalogNameResolved(products: CatalogProduct[], name: string): boolean {
  return findByName(products, name) !== undefined;
}

function matchProduct(products: CatalogProduct[], item: RequestLineInput): CatalogProduct {
  const enteredSku = item.sku?.trim() ?? "";
  const enteredBarcode = item.product_barcode?.trim() ?? "";
  const enteredName = item.product_name.trim();

  const skuMatch = enteredSku ? findByCode(products, enteredSku) : undefined;
  const barcodeMatch = enteredBarcode ? findByCode(products, enteredBarcode) : undefined;

  if (enteredSku && skuMatch === "ambiguous") {
    throw new Error(`SKU "${enteredSku}" matches more than one product.`);
  }
  if (enteredSku && !skuMatch) {
    throw new Error(`SKU "${enteredSku}" does not exist in the product catalog.`);
  }
  if (enteredBarcode && barcodeMatch === "ambiguous") {
    throw new Error(`SKU "${enteredBarcode}" matches more than one product.`);
  }
  if (enteredBarcode && !barcodeMatch) {
    throw new Error(`SKU "${enteredBarcode}" does not exist in the product catalog.`);
  }

  if (
    skuMatch &&
    skuMatch !== "ambiguous" &&
    barcodeMatch &&
    barcodeMatch !== "ambiguous" &&
    skuMatch.barcode !== barcodeMatch.barcode
  ) {
    throw new Error(`SKU "${enteredSku}" does not match barcode "${enteredBarcode}".`);
  }

  const coded =
    (skuMatch && skuMatch !== "ambiguous" ? skuMatch : null) ??
    (barcodeMatch && barcodeMatch !== "ambiguous" ? barcodeMatch : null);
  if (coded) return coded;

  if (enteredName) {
    const asCode = findByCode(products, enteredName);
    if (asCode === "ambiguous") {
      throw new Error(`SKU "${enteredName}" matches more than one product.`);
    }
    if (asCode) return asCode;

    const asName = findByName(products, enteredName);
    if (asName === "ambiguous") {
      throw new Error(`Product name "${enteredName}" matches more than one catalog SKU. Pick the SKU.`);
    }
    if (asName) return asName;
  }

  throw new Error("Choose a product SKU from the catalog. Free-text items are not allowed.");
}

export function resolveRequestLine(products: CatalogProduct[], item: RequestLineInput): ResolvedRequestLine {
  const product = matchProduct(products, item);
  return {
    product_name: product.clean_name,
    product_barcode: product.barcode,
    sku: product.sku,
    qty: item.qty,
    rsp: item.rsp ?? product.rsp ?? null,
  };
}

export function collectCatalogSkuErrors(products: CatalogProduct[], items: RequestLineInput[]): string[] {
  const errors: string[] = [];
  const seen = new Set<string>();

  for (const item of items) {
    try {
      resolveRequestLine(products, item);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Invalid SKU.";
      if (!seen.has(message)) {
        seen.add(message);
        errors.push(message);
      }
    }
  }

  return errors;
}
