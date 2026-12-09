/**
 * Modal for adding stock to an existing active product via POST /api/products/:id/restock.
 */
import { useState, type FormEvent } from "react";
import type { Product } from "../api/products.js";

interface RestockModalProps {
  product: Product;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onSubmit: (payload: { qty: number; note?: string }) => void;
}

export function RestockModal({
  product,
  isSubmitting,
  errorMessage,
  onClose,
  onSubmit,
}: RestockModalProps) {
  const [qty, setQty] = useState("10");
  const [note, setNote] = useState("");
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setLocalError(null);

    const parsedQty = Number(qty);
    if (!Number.isInteger(parsedQty) || parsedQty < 1) {
      setLocalError("Quantity must be a positive whole number");
      return;
    }

    onSubmit({
      qty: parsedQty,
      note: note.trim() || undefined,
    });
  }

  const displayError = localError ?? errorMessage;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            Restock Product
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
          >
            Close
          </button>
        </div>

        <p className="mt-1 text-sm text-slate-600">
          {product.name} {product.size ? `(${product.size})` : ""} — Current
          stock: <span className="font-semibold">{product.stockQty}</span>
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {displayError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {displayError}
            </div>
          ) : null}

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Quantity to Add *
            </label>
            <input
              type="number"
              min={1}
              step={1}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Note (optional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Distributor delivery"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {isSubmitting ? "Restocking..." : "Add Stock"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
