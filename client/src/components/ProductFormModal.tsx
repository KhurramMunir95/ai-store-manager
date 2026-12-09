/**
 * Modal form for creating and editing products.
 * Allows initial stockQty on create, and keeps stockQty read-only on edit.
 */
import { useState, type FormEvent } from "react";
import type {
  CreateProductPayload,
  Product,
  UpdateProductPayload,
} from "../api/products.js";

interface ProductFormModalProps {
  product: Product | null;
  isSubmitting: boolean;
  errorMessage: string | null;
  onClose: () => void;
  onCreate: (payload: CreateProductPayload) => void;
  onUpdate: (id: string, payload: UpdateProductPayload) => void;
}

function parseNonNegativeInt(raw: string, fieldLabel: string): number {
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0) {
    throw new Error(`${fieldLabel} must be a non-negative whole number`);
  }
  return num;
}

export function ProductFormModal({
  product,
  isSubmitting,
  errorMessage,
  onClose,
  onCreate,
  onUpdate,
}: ProductFormModalProps) {
  const isEditMode = product !== null;

  const [name, setName] = useState(product?.name ?? "");
  const [size, setSize] = useState(product?.size ?? "");
  const [category, setCategory] = useState(product?.category ?? "");
  const [sku, setSku] = useState(product?.sku ?? "");
  const [aliasesInput, setAliasesInput] = useState(
    product?.aliases.join(", ") ?? ""
  );
  const [costPrice, setCostPrice] = useState(
    product ? String(product.costPrice) : ""
  );
  const [salePrice, setSalePrice] = useState(
    product ? String(product.salePrice) : ""
  );
  const [stockQty, setStockQty] = useState("0");
  const [reorderLevel, setReorderLevel] = useState(
    product ? String(product.reorderLevel) : "5"
  );
  const [localError, setLocalError] = useState<string | null>(null);

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setLocalError(null);

    try {
      const trimmedName = name.trim();
      if (!trimmedName) {
        throw new Error("Product name is required");
      }

      const parsedCost = parseNonNegativeInt(costPrice, "Cost price");
      const parsedSale = parseNonNegativeInt(salePrice, "Sale price");
      const parsedReorder = parseNonNegativeInt(reorderLevel, "Reorder level");

      const aliases = aliasesInput
        .split(",")
        .map((item) => item.trim())
        .filter((item) => item.length > 0);

      if (isEditMode) {
        onUpdate(product._id, {
          name: trimmedName,
          size: size.trim(),
          category: category.trim(),
          sku: sku.trim(),
          aliases,
          costPrice: parsedCost,
          salePrice: parsedSale,
          reorderLevel: parsedReorder,
        });
      } else {
        const parsedStock = parseNonNegativeInt(stockQty, "Initial stock");
        onCreate({
          name: trimmedName,
          size: size.trim() || undefined,
          category: category.trim() || undefined,
          sku: sku.trim() || undefined,
          aliases,
          costPrice: parsedCost,
          salePrice: parsedSale,
          stockQty: parsedStock,
          reorderLevel: parsedReorder,
        });
      }
    } catch (err: unknown) {
      setLocalError(err instanceof Error ? err.message : "Invalid form input");
    }
  }

  const displayError = localError ?? errorMessage;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">
            {isEditMode ? "Edit Product" : "Add Product"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-1 text-sm text-slate-500 hover:bg-slate-100"
          >
            Close
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {displayError ? (
            <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
              {displayError}
            </div>
          ) : null}

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Name *
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Soya Sauce"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Size (optional)
              </label>
              <input
                type="text"
                value={size}
                onChange={(e) => setSize(e.target.value)}
                placeholder="e.g. 700ml"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Category (optional)
              </label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="e.g. Sauces"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                SKU (optional)
              </label>
              <input
                type="text"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
                placeholder="e.g. SOY-700"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Reorder Level
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={reorderLevel}
                onChange={(e) => setReorderLevel(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700">
              Aliases (comma-separated)
            </label>
            <input
              type="text"
              value={aliasesInput}
              onChange={(e) => setAliasesInput(e.target.value)}
              placeholder="e.g. soy sauce, soya sos, black sauce"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
            <p className="mt-1 text-xs text-slate-500">
              Alternate spellings or Roman Urdu names customers use to search.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Cost Price (PKR) *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={costPrice}
                onChange={(e) => setCostPrice(e.target.value)}
                placeholder="320"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Sale Price (PKR) *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                placeholder="400"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          </div>

          {isEditMode ? (
            <div className="rounded-lg bg-slate-50 p-3 text-sm text-slate-700">
              <span className="font-medium">Current Stock:</span>{" "}
              <span className="font-semibold">{product.stockQty}</span>
              <span className="ml-2 text-xs text-slate-500">
                (Stock changes are tracked via restock/sales movements)
              </span>
            </div>
          ) : (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                Initial Stock Qty
              </label>
              <input
                type="number"
                min={0}
                step={1}
                required
                value={stockQty}
                onChange={(e) => setStockQty(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>
          )}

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
              {isSubmitting
                ? "Saving..."
                : isEditMode
                  ? "Save Changes"
                  : "Create Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
