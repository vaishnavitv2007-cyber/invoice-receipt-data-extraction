/**
 * Editable Invoice Fields & Line Items Form.
 * Preserves `null` for empty fields so missing printed values are never turned into 0.
 * Fully null-safe and guards `items` array and numeric inputs against `NaN`.
 */

import { Plus, Trash2 } from "lucide-react";
import type { InvoiceData, InvoiceItem } from "../types/invoice";
import { normalizeInvoiceData } from "../utils/normalize";

interface EditableInvoiceFormProps {
  data: InvoiceData;
  onChange: (updated: InvoiceData) => void;
}

export default function EditableInvoiceForm({ data, onChange }: EditableInvoiceFormProps) {
  const safeData = normalizeInvoiceData(data);
  const items = Array.isArray(safeData.items) ? safeData.items : [];

  const updateTextField = (key: keyof InvoiceData, raw: string) => {
    const cleaned = raw.trim() === "" ? null : raw;
    onChange({ ...safeData, [key]: cleaned });
  };

  const updateNumberField = (key: keyof InvoiceData, raw: string) => {
    if (raw.trim() === "") {
      onChange({ ...safeData, [key]: null });
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      onChange({ ...safeData, [key]: parsed });
    }
  };

  const updateItem = (index: number, patch: Partial<InvoiceItem>) => {
    const nextItems = items.map((item, idx) =>
      idx === index ? { ...item, ...patch } : item
    );
    onChange({ ...safeData, items: nextItems });
  };

  const updateItemNumber = (
    index: number,
    field: "quantity" | "unit_price" | "amount",
    raw: string
  ) => {
    if (raw.trim() === "") {
      updateItem(index, { [field]: null });
      return;
    }
    const parsed = Number(raw);
    if (Number.isFinite(parsed)) {
      updateItem(index, { [field]: parsed });
    }
  };

  const addItem = () => {
    onChange({
      ...safeData,
      items: [...items, { name: null, quantity: null, unit_price: null, amount: null }],
    });
  };

  const removeItem = (index: number) => {
    onChange({
      ...safeData,
      items: items.filter((_, idx) => idx !== index),
    });
  };

  const inputClass =
    "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 transition focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100";

  const labelClass = "block text-xs font-medium text-slate-600 dark:text-slate-400";

  return (
    <div className="space-y-6 rounded-xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <h2 className="text-base font-semibold text-slate-900 dark:text-white">
          Extracted Fields
        </h2>
        <span className="text-xs text-slate-500 dark:text-slate-400">
          Blank fields remain <code className="font-mono">null</code>
        </span>
      </div>

      {/* Header Fields */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className={labelClass}>Vendor Name *</label>
          <input
            type="text"
            value={safeData.vendor_name ?? ""}
            onChange={(e) => updateTextField("vendor_name", e.target.value)}
            placeholder="null"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Invoice Number *</label>
          <input
            type="text"
            value={safeData.invoice_number ?? ""}
            onChange={(e) => updateTextField("invoice_number", e.target.value)}
            placeholder="null"
            className={`${inputClass} font-mono`}
          />
        </div>

        <div className="sm:col-span-2">
          <label className={labelClass}>Vendor Address</label>
          <input
            type="text"
            value={safeData.vendor_address ?? ""}
            onChange={(e) => updateTextField("vendor_address", e.target.value)}
            placeholder="null"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>GST Number</label>
          <input
            type="text"
            value={safeData.gst_number ?? ""}
            onChange={(e) => updateTextField("gst_number", e.target.value)}
            placeholder="null"
            className={`${inputClass} font-mono`}
          />
        </div>

        <div>
          <label className={labelClass}>Customer Name</label>
          <input
            type="text"
            value={safeData.customer_name ?? ""}
            onChange={(e) => updateTextField("customer_name", e.target.value)}
            placeholder="null"
            className={inputClass}
          />
        </div>

        <div>
          <label className={labelClass}>Invoice Date * (YYYY-MM-DD)</label>
          <input
            type="text"
            value={safeData.invoice_date ?? ""}
            onChange={(e) => updateTextField("invoice_date", e.target.value)}
            placeholder="YYYY-MM-DD"
            className={`${inputClass} font-mono`}
          />
        </div>

        <div>
          <label className={labelClass}>Due Date (YYYY-MM-DD)</label>
          <input
            type="text"
            value={safeData.due_date ?? ""}
            onChange={(e) => updateTextField("due_date", e.target.value)}
            placeholder="YYYY-MM-DD"
            className={`${inputClass} font-mono`}
          />
        </div>

        <div>
          <label className={labelClass}>Currency (ISO e.g. INR, USD)</label>
          <input
            type="text"
            value={safeData.currency ?? ""}
            onChange={(e) => updateTextField("currency", e.target.value.toUpperCase())}
            placeholder="INR / USD"
            className={`${inputClass} font-mono`}
          />
        </div>

        <div>
          <label className={labelClass}>Purchase Order Number</label>
          <input
            type="text"
            value={safeData.purchase_order_number ?? ""}
            onChange={(e) => updateTextField("purchase_order_number", e.target.value)}
            placeholder="null"
            className={`${inputClass} font-mono`}
          />
        </div>

        <div>
          <label className={labelClass}>Payment Method</label>
          <input
            type="text"
            value={safeData.payment_method ?? ""}
            onChange={(e) => updateTextField("payment_method", e.target.value)}
            placeholder="Card / UPI / Cash"
            className={inputClass}
          />
        </div>

        <div className="flex items-end pb-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700 dark:text-slate-200">
            <input
              type="checkbox"
              checked={Boolean(safeData.is_tax_inclusive)}
              onChange={(e) => onChange({ ...safeData, is_tax_inclusive: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
            />
            <span>Tax-inclusive pricing printed</span>
          </label>
        </div>
      </div>

      {/* Monetary Totals */}
      <div className="grid grid-cols-2 gap-4 border-t border-slate-200 pt-5 sm:grid-cols-3 dark:border-slate-800">
        <div>
          <label className={labelClass}>Subtotal</label>
          <input
            type="number"
            step="0.01"
            value={safeData.subtotal ?? ""}
            onChange={(e) => updateNumberField("subtotal", e.target.value)}
            placeholder="null"
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>
        <div>
          <label className={labelClass}>Tax</label>
          <input
            type="number"
            step="0.01"
            value={safeData.tax ?? ""}
            onChange={(e) => updateNumberField("tax", e.target.value)}
            placeholder="null"
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>
        <div>
          <label className={labelClass}>Printed Tax Rate (%)</label>
          <input
            type="number"
            step="0.01"
            value={safeData.tax_rate_percent ?? ""}
            onChange={(e) => updateNumberField("tax_rate_percent", e.target.value)}
            placeholder="null"
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>
        <div>
          <label className={labelClass}>Discount</label>
          <input
            type="number"
            step="0.01"
            value={safeData.discount ?? ""}
            onChange={(e) => updateNumberField("discount", e.target.value)}
            placeholder="null"
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>
        <div>
          <label className={labelClass}>Shipping</label>
          <input
            type="number"
            step="0.01"
            value={safeData.shipping ?? ""}
            onChange={(e) => updateNumberField("shipping", e.target.value)}
            placeholder="null"
            className={`${inputClass} font-mono tabular-nums`}
          />
        </div>
        <div>
          <label className={labelClass}>Grand Total *</label>
          <input
            type="number"
            step="0.01"
            value={safeData.grand_total ?? ""}
            onChange={(e) => updateNumberField("grand_total", e.target.value)}
            placeholder="null"
            className={`${inputClass} font-mono font-semibold tabular-nums`}
          />
        </div>
      </div>

      {/* Line Items */}
      <div className="border-t border-slate-200 pt-5 dark:border-slate-800">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Invoice Items ({items.length})
          </h3>
          <button
            type="button"
            onClick={addItem}
            className="inline-flex whitespace-nowrap shrink-0 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Item</span>
          </button>
        </div>

        {items.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-4 text-center text-xs text-slate-500 dark:bg-slate-950 dark:text-slate-400">
            No line items extracted. Click &ldquo;Add Item&rdquo; to enter line items manually.
          </p>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {items.map((item, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-3 py-3 sm:grid-cols-12">
                <div className="sm:col-span-5">
                  <label className={labelClass}>Item Name</label>
                  <input
                    type="text"
                    value={item?.name ?? ""}
                    onChange={(e) =>
                      updateItem(idx, { name: e.target.value.trim() ? e.target.value : null })
                    }
                    placeholder="Description"
                    className={inputClass}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Qty</label>
                  <input
                    type="number"
                    step="0.01"
                    value={item?.quantity ?? ""}
                    onChange={(e) => updateItemNumber(idx, "quantity", e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Unit Price</label>
                  <input
                    type="number"
                    step="0.01"
                    value={item?.unit_price ?? ""}
                    onChange={(e) => updateItemNumber(idx, "unit_price", e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className={labelClass}>Amount</label>
                  <input
                    type="number"
                    step="0.01"
                    value={item?.amount ?? ""}
                    onChange={(e) => updateItemNumber(idx, "amount", e.target.value)}
                    className={`${inputClass} font-mono tabular-nums`}
                  />
                </div>
                <div className="flex items-end justify-end sm:col-span-1">
                  <button
                    type="button"
                    onClick={() => removeItem(idx)}
                    aria-label={`Remove item ${idx + 1}`}
                    className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-rose-500 transition hover:bg-rose-50 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
