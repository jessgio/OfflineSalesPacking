"use client";

import { useEffect, useState } from "react";
import { searchProducts } from "../../lib/marketingDb";

export type SkuPickerValue = {
  sku: string;
  product_barcode: string;
  product_name: string;
  rsp?: number | null;
};

type ProductHit = {
  barcode: string;
  sku: string;
  clean_name: string;
  rsp: number | null;
};

function displayQuery(value: SkuPickerValue): string {
  return value.sku ? `${value.product_name} · ${value.sku}` : value.product_name;
}

export function MarketingSkuPicker({
  value,
  onChange,
}: {
  value: SkuPickerValue;
  onChange: (next: SkuPickerValue) => void;
}) {
  const [query, setQuery] = useState(() => displayQuery(value));
  const [hits, setHits] = useState<ProductHit[]>([]);
  const [open, setOpen] = useState(false);
  const selected = Boolean(value.sku);

  useEffect(() => {
    if (!open || selected) return;
    const term = query.trim();
    if (term.length < 2) return;
    const timer = window.setTimeout(() => {
      searchProducts(term).then(setHits).catch(() => setHits([]));
    }, 250);
    return () => window.clearTimeout(timer);
  }, [open, query, selected]);

  const pick = (hit: ProductHit) => {
    onChange({
      sku: hit.sku,
      product_barcode: hit.barcode,
      product_name: hit.clean_name,
      rsp: hit.rsp,
    });
    setQuery(`${hit.clean_name} · ${hit.sku}`);
    setHits([]);
    setOpen(false);
  };

  return (
    <div className="relative min-w-0 flex-1">
      <input
        value={query}
        onChange={(e) => {
          const next = e.target.value;
          setQuery(next);
          setOpen(true);
          setHits([]);
          onChange({
            sku: "",
            product_barcode: "",
            product_name: next,
            rsp: null,
          });
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => {
          window.setTimeout(() => {
            setOpen(false);
            setHits([]);
          }, 150);
        }}
        placeholder="Search catalog SKU or product name"
        required
        autoComplete="off"
        className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm bg-white text-gray-900 focus:ring-2 focus:ring-violet-400 focus:border-violet-400 outline-none"
      />
      {selected ? (
        <p className="mt-1 text-xs font-mono text-violet-800">SKU {value.sku}</p>
      ) : (
        <p className="mt-1 text-xs text-gray-500">Pick a catalog SKU. Free-text products are not allowed.</p>
      )}
      {open && !selected && hits.length > 0 && (
        <ul className="absolute z-20 mt-1 w-full bg-white border border-gray-200 rounded-lg shadow-lg max-h-48 overflow-auto">
          {hits.map((hit) => (
            <li key={`${hit.sku}:${hit.barcode}`}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(hit)}
                className="w-full text-left px-3 py-2 text-sm hover:bg-violet-50"
              >
                <span className="font-medium">{hit.clean_name}</span>
                <span className="text-gray-600 ml-2 font-mono text-xs">{hit.sku}</span>
                {hit.rsp != null && hit.rsp > 0 && (
                  <span className="text-violet-700 ml-2 text-xs font-semibold">
                    RSP {hit.rsp.toLocaleString("id-ID")}
                  </span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
