"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Download,
  Loader2,
  LogOut,
  Plus,
  Search,
  UploadCloud,
} from "lucide-react";
import {
  CenteredPage,
  DashButton,
  SurfaceCard,
  cx,
  fieldInput,
} from "../../../components/dashboard/primitives";
import { clearMarketingSession, getMarketingSession, setMarketingSession } from "../../../lib/marketingAuth";
import { refreshMarketingSession } from "../../../lib/marketingDb";
import { isAdmin } from "../../../lib/marketingRoles";
import {
  downloadProductCatalogCsv,
  downloadProductImportTemplate,
  parseProductImportCsv,
} from "../../../lib/productImport";
import {
  fetchAllProducts,
  fetchProducts,
  insertProduct,
  upsertProducts,
  type ProductRow,
} from "../../../lib/productsDb";
import { formatIdr } from "../../../lib/shipmentValue";
import type { MarketingSession } from "../../../types/marketing";

const EMPTY_FORM = {
  sku: "",
  barcode: "",
  clean_name: "",
  sociolla_sku: "",
  rsp: "",
};

export default function MarketingSkuAdminPage() {
  const router = useRouter();
  const [session, setSession] = useState<MarketingSession | null>(null);
  const [booting, setBooting] = useState(true);
  const [search, setSearch] = useState("");
  const [products, setProducts] = useState<ProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [exporting, setExporting] = useState(false);
  const [importFileName, setImportFileName] = useState("");
  const [importErrors, setImportErrors] = useState<string[]>([]);
  const [importPreview, setImportPreview] = useState<ProductRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState("");

  useEffect(() => {
    const stored = getMarketingSession();
    if (!stored) {
      setBooting(false);
      return;
    }
    void refreshMarketingSession(stored)
      .then((refreshed) => {
        setMarketingSession(refreshed);
        setSession(refreshed);
      })
      .catch(() => {
        setSession(stored);
      })
      .finally(() => {
        setBooting(false);
      });
  }, []);

  useEffect(() => {
    if (booting) return;
    if (!session) {
      router.replace("/?portal=marketing");
      return;
    }
    if (!isAdmin(session)) {
      router.replace(session.role === "fulfillment" ? "/marketing/fulfill" : "/marketing");
    }
  }, [booting, router, session]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const rows = await fetchProducts(search);
      setProducts(rows);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to load SKUs");
      setProducts([]);
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    if (!session || !isAdmin(session)) return;
    const timer = setTimeout(() => {
      void loadProducts();
    }, 200);
    return () => clearTimeout(timer);
  }, [session, loadProducts]);

  const handleLogout = () => {
    clearMarketingSession();
    setSession(null);
    router.push("/");
  };

  const handleDownloadCurrent = async () => {
    setExporting(true);
    setError("");
    try {
      const rows = await fetchAllProducts();
      downloadProductCatalogCsv(rows);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to download current SKUs");
    } finally {
      setExporting(false);
    }
  };

  const handleImportFile = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setImportFileName(file.name);
    setImportSuccess("");
    setImportErrors([]);
    setImportPreview([]);
    setError("");

    try {
      const text = await file.text();
      const result = parseProductImportCsv(text);
      if (result.errors.length > 0) {
        setImportErrors(result.errors);
        return;
      }
      setImportPreview(result.products);
    } catch (err: unknown) {
      setImportErrors([err instanceof Error ? err.message : "Could not read file"]);
    }
  };

  const handleImportSubmit = async () => {
    if (importPreview.length === 0) return;
    setImporting(true);
    setImportErrors([]);
    setImportSuccess("");
    try {
      const { upserted } = await upsertProducts(importPreview);
      setImportSuccess(
        `Imported ${upserted} SKU${upserted === 1 ? "" : "s"}. Rows with an existing barcode were updated.`
      );
      setImportPreview([]);
      setImportFileName("");
      await loadProducts();
    } catch (err: unknown) {
      setImportErrors([err instanceof Error ? err.message : "Import failed"]);
    } finally {
      setImporting(false);
    }
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const rspDigits = form.rsp.replace(/[^\d]/g, "");
      const created = await insertProduct({
        sku: form.sku.trim() || form.barcode.trim(),
        barcode: form.barcode.trim(),
        clean_name: form.clean_name.trim(),
        sociolla_sku: form.sociolla_sku.trim() || null,
        rsp: rspDigits ? Number.parseInt(rspDigits, 10) : null,
      });
      setSuccess(`Added SKU ${created.sku} — ${created.clean_name}.`);
      setForm(EMPTY_FORM);
      await loadProducts();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Failed to add SKU");
    } finally {
      setSaving(false);
    }
  };

  if (booting) {
    return (
      <CenteredPage>
        <Loader2 className="animate-spin w-10 h-10 text-violet-600" />
      </CenteredPage>
    );
  }

  if (!session || !isAdmin(session)) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gray-100 pb-12">
      <header className="bg-white border-b sticky top-0 z-10 shadow-sm">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Link href="/marketing">
              <DashButton variant="ghost" size="sm" className="p-2 bg-gray-100">
                <ArrowLeft className="w-5 h-5" />
              </DashButton>
            </Link>
            <div>
              <p className="text-xs font-bold uppercase tracking-widest text-violet-600">Admin</p>
              <h1 className="text-xl font-black text-gray-900">Catalog SKUs</h1>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="text-sm text-gray-600 hidden sm:block">{session.displayName}</span>
            <DashButton variant="ghost" size="sm" onClick={handleLogout}>
              <LogOut className="w-4 h-4" /> Sign out
            </DashButton>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        <SurfaceCard className="p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-1">Add a catalog SKU</h2>
          <p className="text-sm text-gray-600 mb-4">
            New SKUs are saved to the existing products table. Requesters can only pick SKUs that already exist here.
          </p>
          <form onSubmit={(event) => void handleSubmit(event)} className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">SKU</label>
              <input
                value={form.sku}
                onChange={(e) => setForm((prev) => ({ ...prev, sku: e.target.value }))}
                placeholder="Defaults to barcode if blank"
                className={fieldInput}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Barcode</label>
              <input
                required
                value={form.barcode}
                onChange={(e) => setForm((prev) => ({ ...prev, barcode: e.target.value }))}
                className={fieldInput}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-gray-700 mb-1">Product name</label>
              <input
                required
                value={form.clean_name}
                onChange={(e) => setForm((prev) => ({ ...prev, clean_name: e.target.value }))}
                className={fieldInput}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">Sociolla SKU</label>
              <input
                value={form.sociolla_sku}
                onChange={(e) => setForm((prev) => ({ ...prev, sociolla_sku: e.target.value }))}
                className={fieldInput}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-gray-700 mb-1">RSP (IDR)</label>
              <input
                inputMode="numeric"
                value={form.rsp}
                onChange={(e) => setForm((prev) => ({ ...prev, rsp: e.target.value }))}
                placeholder="e.g. 189000"
                className={fieldInput}
              />
            </div>
            <div className="sm:col-span-2">
              <DashButton type="submit" variant="primary" size="md" disabled={saving}>
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                Add SKU
              </DashButton>
            </div>
          </form>
          {success && (
            <p className="mt-4 text-sm font-medium text-green-700 bg-green-50 border border-green-200 rounded-lg px-3 py-2">
              {success}
            </p>
          )}
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <h2 className="text-lg font-bold text-gray-900 mb-1">Mass upload SKUs</h2>
          <p className="text-sm text-gray-600 mb-4">
            Download the current catalog in the template format, edit the rows, then upload the same
            file. Matching barcodes are updated. New barcodes are added. Required columns:{" "}
            <span className="font-mono font-semibold">barcode</span>,{" "}
            <span className="font-mono font-semibold">clean_name</span>.
          </p>

          <div className="flex flex-wrap gap-2 mb-6">
            <DashButton
              type="button"
              variant="primary"
              size="md"
              onClick={() => void handleDownloadCurrent()}
              disabled={exporting}
            >
              {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
              Download current SKUs
            </DashButton>
            <DashButton type="button" variant="subtle" size="md" onClick={downloadProductImportTemplate}>
              <Download className="w-4 h-4" /> Download blank template
            </DashButton>
          </div>

          <div className="border-2 border-dashed border-violet-200 bg-violet-50/40 rounded-xl p-8 text-center relative mb-4">
            <input
              type="file"
              accept=".csv,.txt"
              onChange={(event) => void handleImportFile(event)}
              className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
            />
            <UploadCloud className="w-10 h-10 text-violet-600 mx-auto mb-3" />
            <p className="font-semibold text-gray-800">Click or drag a SKU CSV here</p>
            <p className="text-sm text-gray-600 mt-1">
              {importFileName ? `Loaded: ${importFileName}` : "Use the template columns and keep the headers unchanged"}
            </p>
          </div>

          {importErrors.length > 0 && (
            <div className="mb-4 p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800 space-y-1">
              <p className="font-bold">Fix these issues before importing:</p>
              <ul className="list-disc list-inside">
                {importErrors.map((err) => (
                  <li key={err}>{err}</li>
                ))}
              </ul>
            </div>
          )}

          {importSuccess && (
            <div className="mb-4 p-4 rounded-lg bg-green-50 border border-green-200 text-sm text-green-800">
              {importSuccess}
            </div>
          )}

          {importPreview.length > 0 && (
            <div className="space-y-4">
              <p className="text-sm font-bold text-gray-800">
                Preview — {importPreview.length} SKU{importPreview.length === 1 ? "" : "s"}
              </p>
              <div className="border border-gray-200 rounded-xl overflow-hidden max-h-56 overflow-y-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 text-left text-xs font-bold uppercase text-gray-600">
                    <tr>
                      <th className="px-4 py-3">SKU</th>
                      <th className="px-4 py-3">Barcode</th>
                      <th className="px-4 py-3">Name</th>
                      <th className="px-4 py-3 text-right">RSP</th>
                    </tr>
                  </thead>
                  <tbody>
                    {importPreview.slice(0, 50).map((product) => (
                      <tr key={product.barcode} className="border-t border-gray-100">
                        <td className="px-4 py-2 font-mono text-xs">{product.sku}</td>
                        <td className="px-4 py-2 font-mono text-xs">{product.barcode}</td>
                        <td className="px-4 py-2">{product.clean_name}</td>
                        <td className="px-4 py-2 text-right">
                          {product.rsp != null ? formatIdr(product.rsp) : "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {importPreview.length > 50 && (
                <p className="text-xs text-gray-500">Showing the first 50 rows.</p>
              )}
              <DashButton
                type="button"
                variant="primary"
                size="md"
                onClick={() => void handleImportSubmit()}
                disabled={importing}
              >
                {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <UploadCloud className="w-4 h-4" />}
                Upload {importPreview.length} SKU{importPreview.length === 1 ? "" : "s"}
              </DashButton>
            </div>
          )}
        </SurfaceCard>

        <SurfaceCard className="p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900">Existing SKUs</h2>
              <p className="text-sm text-gray-600">Search by SKU, barcode, or product name.</p>
            </div>
            <div className="relative w-full sm:max-w-xs">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search SKU, name, or barcode…"
                className={cx(fieldInput, "w-full pl-9")}
              />
            </div>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {error}
            </div>
          )}

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-violet-600" />
            </div>
          ) : products.length === 0 ? (
            <p className="text-sm text-gray-600 text-center py-10">No SKUs found.</p>
          ) : (
            <div className="border border-gray-200 rounded-xl overflow-x-auto">
              <table className="w-full text-sm min-w-[720px]">
                <thead className="bg-gray-50 text-left text-xs font-bold uppercase text-gray-600">
                  <tr>
                    <th className="px-4 py-3">SKU</th>
                    <th className="px-4 py-3">Barcode</th>
                    <th className="px-4 py-3">Product name</th>
                    <th className="px-4 py-3">Sociolla SKU</th>
                    <th className="px-4 py-3 text-right">RSP</th>
                  </tr>
                </thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.barcode} className="border-t border-gray-100">
                      <td className="px-4 py-3 font-mono text-xs text-gray-800">{product.sku}</td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-600">{product.barcode}</td>
                      <td className="px-4 py-3 text-gray-900">{product.clean_name}</td>
                      <td className="px-4 py-3 font-mono text-xs text-gray-600">
                        {product.sociolla_sku ?? "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        {product.rsp != null ? formatIdr(product.rsp) : "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SurfaceCard>
      </main>
    </div>
  );
}
