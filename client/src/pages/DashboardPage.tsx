/**
 * Owner Dashboard page: today KPI cards, period profit, react-chartjs-2 charts
 * for top sellers and most returned items, plus low-stock and stock-out forecast lists.
 */
import { useQuery } from "@tanstack/react-query";
import {
  BarElement,
  CategoryScale,
  Chart as ChartJS,
  Legend,
  LinearScale,
  Title,
  Tooltip,
  type ChartOptions,
} from "chart.js";
import { useState } from "react";
import { Bar } from "react-chartjs-2";
import { Link } from "react-router-dom";
import {
  fetchDashboardSummary,
  fetchLowStock,
  fetchMostReturned,
  fetchProfitSummary,
  fetchStockoutForecast,
  fetchTopSellers,
  type AnalyticsPeriod,
} from "../api/analytics.js";
import { formatRupees } from "../utils/format.js";

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
);

const PERIOD_OPTIONS: Array<{ value: AnalyticsPeriod; label: string }> = [
  { value: "today", label: "Today" },
  { value: "7d", label: "Last 7 Days" },
  { value: "30d", label: "Last 30 Days" },
  { value: "90d", label: "Last 90 Days" },
];

function truncateLabel(label: string, maxLen = 20): string {
  return label.length > maxLen ? `${label.slice(0, maxLen - 1)}…` : label;
}

export function DashboardPage() {
  const [period, setPeriod] = useState<AnalyticsPeriod>("30d");

  const summaryQuery = useQuery({
    queryKey: ["analytics", "summary"],
    queryFn: fetchDashboardSummary,
  });

  const profitQuery = useQuery({
    queryKey: ["analytics", "profit", period],
    queryFn: () => fetchProfitSummary(period),
  });

  const topSellersQuery = useQuery({
    queryKey: ["analytics", "top-sellers", period],
    queryFn: () => fetchTopSellers(period, 8),
  });

  const mostReturnedQuery = useQuery({
    queryKey: ["analytics", "most-returned", period],
    queryFn: () => fetchMostReturned(period, 8),
  });

  const lowStockQuery = useQuery({
    queryKey: ["analytics", "low-stock"],
    queryFn: fetchLowStock,
  });

  const forecastQuery = useQuery({
    queryKey: ["analytics", "stockout-forecast"],
    queryFn: fetchStockoutForecast,
  });

  const summary = summaryQuery.data;
  const periodProfit = profitQuery.data;
  const topSellers = topSellersQuery.data?.items ?? [];
  const mostReturned = mostReturnedQuery.data?.items ?? [];
  const lowStockItems = lowStockQuery.data?.items ?? [];
  const forecastItems = forecastQuery.data?.items ?? [];
  const thresholdDays = forecastQuery.data?.thresholdDays ?? 7;

  const topSellersChartData = {
    labels: topSellers.map((item) => truncateLabel(item.name)),
    datasets: [
      {
        label: "Units Sold",
        data: topSellers.map((item) => item.soldQty),
        backgroundColor: "rgba(15, 23, 42, 0.85)",
        borderRadius: 6,
      },
    ],
  };

  const topSellersOptions: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { display: false },
      tooltip: {
        callbacks: {
          afterLabel: (ctx) => {
            const item = topSellers[ctx.dataIndex];
            return item
              ? `Revenue: ${formatRupees(item.revenue)} | Profit: ${formatRupees(item.profit)}`
              : "";
          },
        },
      },
    },
    scales: {
      y: { beginAtZero: true, ticks: { precision: 0 } },
    },
  };

  const returnsChartData = {
    labels: mostReturned.map((item) => truncateLabel(item.name)),
    datasets: [
      {
        label: "Returned Qty",
        data: mostReturned.map((item) => item.returnedQty),
        backgroundColor: "rgba(217, 119, 6, 0.85)",
        borderRadius: 6,
      },
      {
        label: "Damaged Qty",
        data: mostReturned.map((item) => item.damagedQty),
        backgroundColor: "rgba(220, 38, 38, 0.8)",
        borderRadius: 6,
      },
    ],
  };

  const returnsOptions: ChartOptions<"bar"> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: "top" },
      tooltip: {
        callbacks: {
          afterBody: (items) => {
            const first = items[0];
            if (!first) return "";
            const row = mostReturned[first.dataIndex];
            if (!row) return "";
            const rateLabel =
              row.returnRate === null
                ? "N/A (0 sold in period)"
                : `${(row.returnRate * 100).toFixed(1)}%`;
            return `Sold: ${row.soldQty} | Return rate: ${rateLabel}`;
          },
        },
      },
    },
    scales: {
      y: { beginAtZero: true, ticks: { precision: 0 } },
    },
  };

  const urgentForecast = forecastItems.filter(
    (item) => item.status === "out_of_stock" || item.aboutToRunOut
  );
  const displayedForecast =
    urgentForecast.length > 0
      ? urgentForecast.slice(0, 12)
      : forecastItems.slice(0, 12);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
          <p className="text-sm text-slate-600">
            Sales, profit, returns, and inventory alerts computed directly from
            store data.
          </p>
        </div>

        <div className="flex items-center gap-1 rounded-lg border border-slate-200 bg-white p-1">
          {PERIOD_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setPeriod(option.value)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                period === option.value
                  ? "bg-slate-900 text-white"
                  : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              {option.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium uppercase text-slate-500">
            Today&apos;s Sales
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {summaryQuery.isLoading
              ? "..."
              : formatRupees(summary?.today.revenue ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary?.today.saleCount ?? 0} bills ·{" "}
            {summary?.today.unitsSold ?? 0} units
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium uppercase text-slate-500">
            Profit ({PERIOD_OPTIONS.find((p) => p.value === period)?.label})
          </div>
          <div className="mt-2 text-2xl font-bold text-emerald-700">
            {profitQuery.isLoading
              ? "..."
              : formatRupees(periodProfit?.profit ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Today: {formatRupees(summary?.today.profit ?? 0)} · Revenue:{" "}
            {formatRupees(periodProfit?.revenue ?? 0)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium uppercase text-slate-500">
            Low Stock Items
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-700">
            {summaryQuery.isLoading ? "..." : (summary?.lowStockCount ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            {summary?.outOfStockCount ?? 0} out of stock ·{" "}
            {summary?.activeProductCount ?? 0} active products
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
          <div className="text-xs font-medium uppercase text-slate-500">
            Stock-Out Alerts (&le; {thresholdDays}d)
          </div>
          <div className="mt-2 text-2xl font-bold text-red-700">
            {summaryQuery.isLoading
              ? "..."
              : (summary?.stockoutAlertCount ?? 0)}
          </div>
          <div className="mt-1 text-xs text-slate-500">
            Based on last 14 days avg daily sales
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Top Sellers (Units Sold)
          </h2>
          {topSellersQuery.isLoading ? (
            <p className="mt-4 text-sm text-slate-500">Loading chart...</p>
          ) : topSellers.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No sales in this period yet.
            </p>
          ) : (
            <div className="mt-4 h-72">
              <Bar data={topSellersChartData} options={topSellersOptions} />
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Most Returned Products
          </h2>
          {mostReturnedQuery.isLoading ? (
            <p className="mt-4 text-sm text-slate-500">Loading chart...</p>
          ) : mostReturned.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No returns in this period.
            </p>
          ) : (
            <div className="mt-4 h-72">
              <Bar data={returnsChartData} options={returnsOptions} />
            </div>
          )}
        </div>
      </div>

      {/* Actionable Inventory Lists */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Low Stock Products
            </h2>
            <Link
              to="/products"
              className="text-xs font-medium text-slate-600 hover:text-slate-900"
            >
              Manage Stock &rarr;
            </Link>
          </div>

          {lowStockQuery.isLoading ? (
            <p className="mt-4 text-sm text-slate-500">Loading low stock...</p>
          ) : lowStockItems.length === 0 ? (
            <p className="mt-4 text-sm text-emerald-700">
              All active products are above their reorder levels.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Product</th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Stock
                    </th>
                    <th className="py-2 pl-3 text-right font-semibold">
                      Reorder At
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {lowStockItems.map((item) => (
                    <tr key={item.productId}>
                      <td className="py-2 pr-3">
                        <span className="font-medium text-slate-900">
                          {item.name}
                        </span>
                        {item.size ? (
                          <span className="ml-1 text-xs text-slate-500">
                            ({item.size})
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                            item.stockQty === 0
                              ? "bg-red-100 text-red-700"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {item.stockQty}
                        </span>
                      </td>
                      <td className="py-2 pl-3 text-right font-mono text-slate-600">
                        {item.reorderLevel}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
          <h2 className="text-base font-semibold text-slate-900">
            Stock-Out Forecast (14-Day Pace)
          </h2>

          {forecastQuery.isLoading ? (
            <p className="mt-4 text-sm text-slate-500">
              Calculating forecast...
            </p>
          ) : displayedForecast.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">
              No active products to forecast yet.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-3 font-semibold">Product</th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Stock
                    </th>
                    <th className="px-3 py-2 text-right font-semibold">
                      Avg / Day
                    </th>
                    <th className="py-2 pl-3 text-right font-semibold">
                      Est. Days Left
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedForecast.map((item) => (
                    <tr key={item.productId}>
                      <td className="py-2 pr-3">
                        <span className="font-medium text-slate-900">
                          {item.name}
                        </span>
                        {item.size ? (
                          <span className="ml-1 text-xs text-slate-500">
                            ({item.size})
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-700">
                        {item.stockQty}
                      </td>
                      <td className="px-3 py-2 text-right font-mono text-slate-600">
                        {item.avgDailySales}
                      </td>
                      <td className="py-2 pl-3 text-right">
                        {item.status === "out_of_stock" ? (
                          <span className="inline-flex rounded-full bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">
                            Out of stock
                          </span>
                        ) : item.status === "no_recent_sales" ? (
                          <span className="text-xs text-slate-400">
                            No recent sales
                          </span>
                        ) : (
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-xs font-semibold ${
                              item.aboutToRunOut
                                ? "bg-amber-100 text-amber-800"
                                : "bg-emerald-100 text-emerald-700"
                            }`}
                          >
                            {item.daysLeft}d
                          </span>
                        )}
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
