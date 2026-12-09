/**
 * Owner Sales page: create a new multi-item sale and inspect recent sales history.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { ApiError } from "../api/client.js";
import { fetchProducts, type Product } from "../api/products.js";
import { createSaleRequest, fetchSales } from "../api/sales.js";
import { formatRupees } from "../utils/format.js";

interface CartLine {
  product: Product;
  qty: number;
}

export function SalesPage() {
  const queryClient = useQueryClient();
  const [productFilter, setProductFilter] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [saleSuccess, setSaleSuccess] = useState<string | null>(null);

  const productsQuery = useQuery({
    queryKey: ["products", { q: productFilter, includeInactive: false }],
    queryFn: () => fetchProducts({ q: productFilter, includeInactive: false }),
  });

  const salesQuery = useQuery({
    queryKey: ["sales"],
    queryFn: () => fetchSales(50),
  });

  const createSaleMutation = useMutation({
    mutationFn: (items: Array<{ productId: string; qty: number }>) =>
      createSaleRequest(items),
    onSuccess: async (data) => {
      setSaleError(null);
      setSaleSuccess(
        `Sale recorded (${formatRupees(data.sale.totalAmount)}). Stock updated.`
      );
      setCart([]);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["sales"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]);
    },
    onError: (err: unknown) => {
      setSaleSuccess(null);
      setSaleError(
        err instanceof ApiError ? err.message : "Failed to complete sale"
      );
    },
  });

  function addToCart(product: Product): void {
    setSaleError(null);
    setSaleSuccess(null);
    if (product.stockQty <= 0) {
      setSaleError(`"${product.name}" is out of stock.`);
      return;
    }

    setCart((prev) => {
      const existing = prev.find((line) => line.product._id === product._id);
      if (existing) {
        if (existing.qty >= product.stockQty) {
          setSaleError(
            `Only ${product.stockQty} units of "${product.name}" are available.`
          );
          return prev;
        }
        return prev.map((line) =>
          line.product._id === product._id
            ? { ...line, qty: line.qty + 1 }
            : line
        );
      }
      return [...prev, { product, qty: 1 }];
    });
  }

  function updateQty(productId: string, nextQty: number): void {
    if (nextQty <= 0) {
      setCart((prev) => prev.filter((line) => line.product._id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((line) => {
        if (line.product._id !== productId) return line;
        const clamped = Math.min(nextQty, line.product.stockQty);
        return { ...line, qty: clamped };
      })
    );
  }

  const cartTotal = useMemo(
    () =>
      cart.reduce(
        (sum, line) => sum + line.product.salePrice * line.qty,
        0
      ),
    [cart]
  );

  function handleSubmitSale(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    if (cart.length === 0) {
      setSaleError("Add at least one product to record a sale.");
      return;
    }
    createSaleMutation.mutate(
      cart.map((line) => ({ productId: line.product._id, qty: line.qty }))
    );
  }

  const products = productsQuery.data?.products ?? [];
  const sales = salesQuery.data?.sales ?? [];

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Sales</h1>
        <p className="text-sm text-slate-600">
          Record a new customer sale and review past transactions.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <h2 className="text-lg font-semibold text-slate-900">New Sale</h2>

          <input
            type="search"
            value={productFilter}
            onChange={(e) => setProductFilter(e.target.value)}
            placeholder="Search products to add..."
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />

          <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
            {productsQuery.isLoading ? (
              <p className="p-3 text-sm text-slate-500">Loading products...</p>
            ) : products.length === 0 ? (
              <p className="p-3 text-sm text-slate-500">No matching products.</p>
            ) : (
              products.map((product) => (
                <div
                  key={product._id}
                  className="flex items-center justify-between gap-2 px-3 py-2 text-sm"
                >
                  <div>
                    <div className="font-medium text-slate-900">
                      {product.name}{" "}
                      {product.size ? (
                        <span className="text-xs text-slate-500">
                          ({product.size})
                        </span>
                      ) : null}
                    </div>
                    <div className="text-xs text-slate-500">
                      {formatRupees(product.salePrice)} · Stock:{" "}
                      {product.stockQty}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={product.stockQty === 0}
                    onClick={() => addToCart(product)}
                    className="rounded border border-slate-300 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {product.stockQty === 0 ? "Out" : "+ Add"}
                  </button>
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSubmitSale} className="space-y-3 border-t border-slate-200 pt-4">
            <h3 className="text-sm font-semibold text-slate-800">
              Sale Items ({cart.length})
            </h3>

            {saleError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {saleError}
              </div>
            ) : null}

            {saleSuccess ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {saleSuccess}
              </div>
            ) : null}

            {cart.length === 0 ? (
              <p className="text-sm text-slate-500">
                Select products above to build a bill.
              </p>
            ) : (
              <div className="space-y-2">
                {cart.map((line) => (
                  <div
                    key={line.product._id}
                    className="flex items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 text-sm"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-medium text-slate-900">
                        {line.product.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatRupees(line.product.salePrice)} each (max{" "}
                        {line.product.stockQty})
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={1}
                        max={line.product.stockQty}
                        value={line.qty}
                        onChange={(e) =>
                          updateQty(line.product._id, Number(e.target.value))
                        }
                        className="w-16 rounded border border-slate-300 px-2 py-1 text-right text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => updateQty(line.product._id, 0)}
                        className="rounded px-2 py-1 text-xs text-red-600 hover:bg-red-50"
                      >
                        Remove
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between border-t border-slate-200 pt-3">
              <span className="text-sm font-medium text-slate-600">Total</span>
              <span className="text-lg font-bold text-slate-900">
                {formatRupees(cartTotal)}
              </span>
            </div>

            <button
              type="submit"
              disabled={cart.length === 0 || createSaleMutation.isPending}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {createSaleMutation.isPending
                ? "Recording Sale..."
                : "Complete Sale"}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <h2 className="text-lg font-semibold text-slate-900">
            Recent Sales History
          </h2>

          {salesQuery.isLoading ? (
            <p className="mt-4 text-sm text-slate-500">Loading sales...</p>
          ) : salesQuery.isError ? (
            <p className="mt-4 text-sm text-red-700">Failed to load sales.</p>
          ) : sales.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">No sales recorded yet.</p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Date</th>
                    <th className="px-3 py-2.5 font-semibold">Items</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Total
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Profit
                    </th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sales.map((sale) => {
                    const profit = sale.totalAmount - sale.totalCost;
                    return (
                      <tr key={sale._id} className="hover:bg-slate-50">
                        <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-500">
                          {new Date(sale.createdAt).toLocaleString()}
                        </td>
                        <td className="px-3 py-2.5 text-slate-800">
                          <ul className="space-y-0.5 text-xs">
                            {sale.items.map((item, idx) => (
                              <li key={`${item.product}-${idx}`}>
                                {item.name} × {item.qty} (
                                {formatRupees(item.unitPrice)})
                              </li>
                            ))}
                          </ul>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono font-medium text-slate-900">
                          {formatRupees(sale.totalAmount)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right font-mono text-emerald-700">
                          {formatRupees(profit)}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right">
                          <Link
                            to={`/returns?saleId=${sale._id}`}
                            className="rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                          >
                            Return
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
