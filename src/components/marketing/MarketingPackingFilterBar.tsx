"use client";

import { Filter, Search } from "lucide-react";
import { SurfaceCard, fieldInput } from "../dashboard/primitives";
import {
  ALL_QUEUE_FILTER,
  PACKING_DATE_FIELD_OPTIONS,
  PACKING_STATUS_OPTIONS,
  hasPackingPortalFilters,
  type PackingPortalFilters,
  type QueueDateField,
} from "../../lib/marketingQueueFilters";

export function MarketingPackingFilterBar({
  filters,
  filterOptions,
  resultCount,
  totalCount,
  onFiltersChange,
  onClearFilters,
  showStatusFilter = false,
  dateFields = ["submitted", "due"],
}: {
  filters: PackingPortalFilters;
  filterOptions: {
    requesters: Array<{ email: string; name: string }>;
    purposes: Array<{ key: string; label: string }>;
  };
  resultCount: number;
  totalCount: number;
  onFiltersChange: (filters: PackingPortalFilters) => void;
  onClearFilters: () => void;
  showStatusFilter?: boolean;
  dateFields?: QueueDateField[];
}) {
  const activeFilters = hasPackingPortalFilters(filters);
  const dateFieldOptions = PACKING_DATE_FIELD_OPTIONS.filter((option) =>
    dateFields.includes(option.value)
  );

  return (
    <SurfaceCard className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-violet-700">
          <Filter className="w-4 h-4" />
          <span className="text-xs font-bold uppercase tracking-wide">Filter orders</span>
        </div>
        <p className="text-xs text-gray-600 tabular-nums">
          {resultCount} of {totalCount} shown
        </p>
      </div>

      <div className="relative">
        <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
        <input
          type="search"
          value={filters.keyword}
          onChange={(e) => onFiltersChange({ ...filters, keyword: e.target.value })}
          placeholder="Search recipient, barcode, requester, purpose, SKU, notes…"
          className={`${fieldInput} pl-9`}
        />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <div className="min-w-0">
          <label className="block text-[10px] font-bold uppercase text-gray-600 mb-1">Requester</label>
          <select
            value={filters.requester}
            onChange={(e) => onFiltersChange({ ...filters, requester: e.target.value })}
            className={fieldInput}
          >
            <option value={ALL_QUEUE_FILTER}>All requesters</option>
            {filterOptions.requesters.map((requester) => (
              <option key={requester.email} value={requester.email}>
                {requester.name}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label className="block text-[10px] font-bold uppercase text-gray-600 mb-1">Purpose</label>
          <select
            value={filters.purpose}
            onChange={(e) => onFiltersChange({ ...filters, purpose: e.target.value })}
            className={fieldInput}
          >
            <option value={ALL_QUEUE_FILTER}>All purposes</option>
            {filterOptions.purposes.map((purpose) => (
              <option key={purpose.key || "__none__"} value={purpose.key}>
                {purpose.label}
              </option>
            ))}
          </select>
        </div>
        {showStatusFilter && (
          <div className="min-w-0">
            <label className="block text-[10px] font-bold uppercase text-gray-600 mb-1">Status</label>
            <select
              value={filters.status}
              onChange={(e) =>
                onFiltersChange({
                  ...filters,
                  status: e.target.value as PackingPortalFilters["status"],
                })
              }
              className={fieldInput}
            >
              <option value={ALL_QUEUE_FILTER}>All statuses</option>
              {PACKING_STATUS_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        )}
        <div className="min-w-0">
          <label className="block text-[10px] font-bold uppercase text-gray-600 mb-1">Date field</label>
          <select
            value={filters.dateField}
            onChange={(e) =>
              onFiltersChange({
                ...filters,
                dateField: e.target.value as QueueDateField,
              })
            }
            className={fieldInput}
          >
            {dateFieldOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <div className="min-w-0">
          <label className="block text-[10px] font-bold uppercase text-gray-600 mb-1">From date</label>
          <input
            type="date"
            value={filters.dateFrom}
            onChange={(e) => onFiltersChange({ ...filters, dateFrom: e.target.value })}
            className={fieldInput}
          />
        </div>
        <div className="min-w-0">
          <label className="block text-[10px] font-bold uppercase text-gray-600 mb-1">To date</label>
          <input
            type="date"
            value={filters.dateTo}
            onChange={(e) => onFiltersChange({ ...filters, dateTo: e.target.value })}
            className={fieldInput}
          />
        </div>
      </div>

      {activeFilters && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onClearFilters}
            className="text-xs font-bold text-violet-700 hover:text-violet-900"
          >
            Clear filters
          </button>
        </div>
      )}
    </SurfaceCard>
  );
}
