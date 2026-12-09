/**
 * Owner Returns page: record product returns (with damaged/restock control) and view history.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { useSearchParams } from "react-router-dom";
import { ApiError } from "../api/client.js";
import { createReturnRequest, fetchReturns } from "../api/returns.js";
import { fetchSaleById, fetchSales } from "../api/sales.js";
import { formatRupees } from "../utils/format.js";

export function ReturnsPage() {
  const queryClient = useQueryClient();
  const [searchParams] = useSearchParams();
  const initialSaleId = searchParams.get("saleId") ?? "";

  const [saleId, setSaleId] = useState(initialSaleId);
  const [productId, setProductId] = useState("");
  const [qty, setQty] = useState("1");
  const [reason, setReason] = useState("");
  const [damaged, setDamaged] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const salesQuery = useQuery({
    queryKey: ["sales"],
    queryFn: () => fetchSales(50),
  });

  const saleDetailQuery = useQuery({
    queryKey: ["sale", saleId],
    queryFn: () => fetchSaleById(saleId),
    enabled: saleId.length > 0,
  });

  const returnsQuery = useQuery({
    queryKey: ["returns"],
    queryFn: () => fetchReturns(50),
  });

  useEffect(() => {
    const firstItem = saleDetailQuery.data?.sale.items[0];
    if (firstItem && !productId) {
      setProductId(firstItem.product);
    }
  }, [saleDetailQuery.data, productId]);

  const createReturnMutation = useMutation({
    mutationFn: createReturnRequest,
    onSuccess: async (data) => {
      setFormError(null);
      setFormSuccess(
        data.return.restocked
          ? `Return saved and ${data.return.qty} unit(s) added back to stock.`
          : `Return saved as damaged — stock was NOT restocked.`
      );
      setQty("1");
      setReason("");
      setDamaged(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["returns"] }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["sale", saleId] }),
      ]);
    },
    onError: (err: unknown) => {
      setFormSuccess(null);
      setFormError(
        err instanceof ApiError ? err.message : "Failed to record return"
      );
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const parsedQty = Number(qty);
    if (!saleId || !productId) {
      setFormError("Please select a sale and product.");
      return;
    }
    if (!Number.isInteger(parsedQty) || parsedQty < 1) {
      setFormError("Return quantity must be a positive whole number.");
      return;
    }

    createReturnMutation.mutate({
      saleId,
      productId,
      qty: parsedQty,
      reason: reason.trim(),
      damaged,
    });
  }

  const sales = salesQuery.data?.sales ?? [];
  const saleDetail = saleDetailQuery.data;
  const returnsList = returnsQuery.data?.returns ?? [];

  return (
    <section className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Returns</h1>
        <p className="text-sm text-slate-600">
          Process customer returns. Non-damaged returns automatically restore
          stock.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <h2 className="text-lg font-semibold text-slate-900">
            Record Return
          </h2>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            {formError ? (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                {formError}
              </div>
            ) : null}

            {formSuccess ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">
                {formSuccess}
              </div>
            ) : null}

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Select Sale *
              </label>
              <select
                required
                value={saleId}
                onChange={(e) => {
                  setSaleId(e.target.value);
                  setProductId("");
                }}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                <option value="">-- Choose a sale --</option>
                {sales.map((sale) => (
                  <option key={sale._id} value={sale._id}>
                    {new Date(sale.createdAt).toLocaleDateString()} —{" "}
                    {formatRupees(sale.totalAmount)} ({sale.items.length}{" "}
                    item{sale.items.length === 1 ? "" : "s"})
                  </option>
                ))}
              </select>
            </div>

            {saleDetail ? (
              <div>
                <label className="block text-sm font-medium text-slate-700">
                  Select Product from Sale *
                </label>
                <select
                  required
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
                >
                  <option value="">-- Choose an item --</option>
                  {saleDetail.sale.items.map((item) => {
                    const returned =
                      saleDetail.returnedQtyByProduct[item.product] ?? 0;
                    const remaining = Math.max(0, item.qty - returned);
                    return (
                      <option
                        key={item.product}
                        value={item.product}
                        disabled={remaining === 0}
                      >
                        {item.name} (Sold: {item.qty}, Remaining: {remaining})
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : null}

            <div>
              <label className="block text-sm font-medium text-slate-700">
                Quantity *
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
                Reason *
              </label>
              <input
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="e.g. Customer changed mind / Damaged seal"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={damaged}
                onChange={(e) => setDamaged(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              Item is damaged / expired (do NOT restock)
            </label>

            <button
              type="submit"
              disabled={createReturnMutation.isPending}
              className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              {createReturnMutation.isPending
                ? "Recording Return..."
                : "Submit Return"}
            </button>
          </form>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <h2 className="text-lg font-semibold text-slate-900">
            Returns History
          </h2>

          {returnsQuery.isLoading ? (
            <p className="mt-4 text-sm text-slate-500">Loading returns...</p>
          ) : returnsQuery.isError ? (
            <p className="mt-4 text-sm text-red-700">
              Failed to load returns.
            </p>
          ) : returnsList.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No returns recorded yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Date</th>
                    <th className="px-3 py-2.5 font-semibold">Product</th>
                    <th className="px-3 py-2.5 text-right font-semibold">
                      Qty
                    </th>
                    <th className="px-3 py-2.5 font-semibold">Reason</th>
                    <th className="px-3 py-2.5 font-semibold">Stock Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {returnsList.map((ret) => (
                    <tr key={ret._id} className="hover:bg-slate-50">
                      <td className="whitespace-nowrap px-3 py-2.5 text-xs text-slate-500">
                        {new Date(ret.createdAt).toLocaleString()}
                      </td>
                      <td className="px-3 py-2.5 font-medium text-slate-900">
                        {ret.productName}
                      </td>
                      <td className="px-3 py-2.5 text-right font-mono">
                        {ret.qty}
                      </td>
                      <td className="px-3 py-2.5 text-slate-600">
                        {ret.reason}
                      </td>
                      <td className="whitespace-nowrap px-3 py-2.5">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                            ret.restocked
                              ? "bg-emerald-100 text-emerald-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {ret.restocked ? "Restocked" : "Damaged (Not Restocked)"}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
