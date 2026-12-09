/**
 * Owner products catalog page: search, add, edit, and soft-archive products.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ApiError } from "../api/client.js";
import {
  createProductRequest,
  fetchProducts,
  restockProductRequest,
  softDeleteProductRequest,
  updateProductRequest,
  type CreateProductPayload,
  type Product,
  type UpdateProductPayload,
} from "../api/products.js";
import { ProductFormModal } from "../components/ProductFormModal.js";
import { RestockModal } from "../components/RestockModal.js";
import { formatRupees } from "../utils/format.js";

export function ProductsPage() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [includeInactive, setIncludeInactive] = useState(false);
  const [modalProduct, setModalProduct] = useState<Product | null | undefined>(
    undefined
  );
  const [restockTarget, setRestockTarget] = useState<Product | null>(null);
  const [mutationError, setMutationError] = useState<string | null>(null);
  const [restockError, setRestockError] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: ["products", { q: search, includeInactive }],
    queryFn: () => fetchProducts({ q: search, includeInactive }),
  });

  const invalidateProducts = async (): Promise<void> => {
    await queryClient.invalidateQueries({ queryKey: ["products"] });
  };

  const createMutation = useMutation({
    mutationFn: (payload: CreateProductPayload) => createProductRequest(payload),
    onSuccess: async () => {
      setMutationError(null);
      setModalProduct(undefined);
      await invalidateProducts();
    },
    onError: (err: unknown) => {
      setMutationError(
        err instanceof ApiError ? err.message : "Failed to create product"
      );
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: UpdateProductPayload;
    }) => updateProductRequest(id, payload),
    onSuccess: async () => {
      setMutationError(null);
      setModalProduct(undefined);
      await invalidateProducts();
    },
    onError: (err: unknown) => {
      setMutationError(
        err instanceof ApiError ? err.message : "Failed to update product"
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => softDeleteProductRequest(id),
    onSuccess: async () => {
      await invalidateProducts();
    },
  });

  const restockMutation = useMutation({
    mutationFn: ({
      id,
      qty,
      note,
    }: {
      id: string;
      qty: number;
      note?: string;
    }) => restockProductRequest(id, { qty, note }),
    onSuccess: async () => {
      setRestockError(null);
      setRestockTarget(null);
      await invalidateProducts();
    },
    onError: (err: unknown) => {
      setRestockError(
        err instanceof ApiError ? err.message : "Failed to restock product"
      );
    },
  });

  function handleArchive(product: Product): void {
    if (
      window.confirm(
        `Archive "${product.name}"? It will stay in past sales/returns history but hide from active lists.`
      )
    ) {
      deleteMutation.mutate(product._id);
    }
  }

  function handleRestore(product: Product): void {
    updateMutation.mutate({
      id: product._id,
      payload: { isActive: true },
    });
  }

  const products = productsQuery.data?.products ?? [];

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Products</h1>
          <p className="text-sm text-slate-600">
            Manage store items, prices, and search aliases.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setMutationError(null);
            setModalProduct(null);
          }}
          className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
        >
          + Add Product
        </button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, alias, SKU, or category..."
          className="w-full max-w-md rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
        />

        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            checked={includeInactive}
            onChange={(e) => setIncludeInactive(e.target.checked)}
            className="h-4 w-4 rounded border-slate-300"
          />
          Show archived products
        </label>
      </div>

      {productsQuery.isLoading ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          Loading products...
        </div>
      ) : productsQuery.isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          Could not load products:{" "}
          {productsQuery.error instanceof Error
            ? productsQuery.error.message
            : "Unknown error"}
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          No products found. Click &ldquo;Add Product&rdquo; to add your first
          item.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-xs">
          <table className="w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3 font-semibold">Product</th>
                <th className="px-4 py-3 font-semibold">Category / SKU</th>
                <th className="px-4 py-3 font-semibold">Aliases</th>
                <th className="px-4 py-3 text-right font-semibold">Cost</th>
                <th className="px-4 py-3 text-right font-semibold">Sale</th>
                <th className="px-4 py-3 text-right font-semibold">Stock</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {products.map((product) => {
                const isLowStock = product.stockQty <= product.reorderLevel;
                return (
                  <tr
                    key={product._id}
                    className={
                      product.isActive ? "hover:bg-slate-50" : "bg-slate-50/60 opacity-70"
                    }
                  >
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">
                        {product.name}
                        {!product.isActive ? (
                          <span className="ml-2 rounded bg-slate-200 px-1.5 py-0.5 text-xs text-slate-700">
                            Archived
                          </span>
                        ) : null}
                      </div>
                      {product.size ? (
                        <div className="text-xs text-slate-500">
                          {product.size}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-4 py-3 text-slate-600">
                      <div>{product.category || "—"}</div>
                      {product.sku ? (
                        <div className="font-mono text-xs text-slate-400">
                          {product.sku}
                        </div>
                      ) : null}
                    </td>

                    <td className="px-4 py-3">
                      {product.aliases.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {product.aliases.map((alias) => (
                            <span
                              key={alias}
                              className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-700"
                            >
                              {alias}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>

                    <td className="px-4 py-3 text-right font-mono text-slate-700">
                      {formatRupees(product.costPrice)}
                    </td>

                    <td className="px-4 py-3 text-right font-mono font-medium text-slate-900">
                      {formatRupees(product.salePrice)}
                    </td>

                    <td className="px-4 py-3 text-right">
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                          product.stockQty === 0
                            ? "bg-red-100 text-red-700"
                            : isLowStock
                              ? "bg-amber-100 text-amber-800"
                              : "bg-emerald-100 text-emerald-700"
                        }`}
                      >
                        {product.stockQty}
                      </span>
                    </td>

                    <td className="px-4 py-3 text-right">
                      <div className="flex justify-end gap-2">
                        {product.isActive ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRestockError(null);
                              setRestockTarget(product);
                            }}
                            className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Restock
                          </button>
                        ) : null}
                        <button
                          type="button"
                          onClick={() => {
                            setMutationError(null);
                            setModalProduct(product);
                          }}
                          className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          Edit
                        </button>
                        {product.isActive ? (
                          <button
                            type="button"
                            onClick={() => handleArchive(product)}
                            disabled={deleteMutation.isPending}
                            className="rounded border border-red-200 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50"
                          >
                            Archive
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleRestore(product)}
                            disabled={updateMutation.isPending}
                            className="rounded border border-emerald-200 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-50 disabled:opacity-50"
                          >
                            Restore
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {modalProduct !== undefined ? (
        <ProductFormModal
          product={modalProduct}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
          errorMessage={mutationError}
          onClose={() => setModalProduct(undefined)}
          onCreate={(payload) => createMutation.mutate(payload)}
          onUpdate={(id, payload) => updateMutation.mutate({ id, payload })}
        />
      ) : null}

      {restockTarget !== null ? (
        <RestockModal
          product={restockTarget}
          isSubmitting={restockMutation.isPending}
          errorMessage={restockError}
          onClose={() => setRestockTarget(null)}
          onSubmit={({ qty, note }) =>
            restockMutation.mutate({ id: restockTarget._id, qty, note })
          }
        />
      ) : null}
    </section>
  );
}
