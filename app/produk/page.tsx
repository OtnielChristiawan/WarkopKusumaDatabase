"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronDown, RefreshCw } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import {
  CategoryBarChart,
  CategoryPieChart,
  CategoryTrendChart,
  ProductProfitScatterChart,
  TopProfitProductChart,
} from "@/components/Charts";

const money = (v: number | string | null | undefined) =>
  "Rp " +
  Number(v || 0).toLocaleString("id-ID", {
    maximumFractionDigits: 0,
  });

const num = (v: number | string | null | undefined) =>
  Number(v || 0).toLocaleString("id-ID");

function formatDate(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function defaultStart() {
  const now = new Date();
  return formatDate(new Date(now.getFullYear(), now.getMonth() - 1, 1));
}

function defaultEnd() {
  const now = new Date();
  return formatDate(new Date(now.getFullYear(), now.getMonth(), 0));
}

type ProductRow = {
  product_name: string;
  category: string;
  qty: number;
  revenue: number;
  total_cost: number;
  profit: number;
  margin: number;
  stock_qty: number | null;
};

type ProductsResponse = {
  categories: string[];
  kpi: {
    active_products: number;
    qty: number;
    revenue: number;
    total_cost: number;
    profit: number;
    margin: number;
  };
  byCategory: {
    category: string;
    qty: number;
    revenue: number;
    profit: number;
  }[];
  products: ProductRow[];
  trend: {
    date: string;
    minuman: number;
    makanan: number;
    dll: number;
  }[];
};

export default function ProdukPage() {
  const [start, setStart] = useState(defaultStart());
  const [end, setEnd] = useState(defaultEnd());
  const [category, setCategory] = useState("");
  const [search, setSearch] = useState("");

  const [data, setData] = useState<ProductsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const query = useMemo(
    () =>
      `/api/products?start=${start}&end=${end}&category=${encodeURIComponent(
        category
      )}&search=${encodeURIComponent(search)}`,
    [start, end, category, search]
  );

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(query, { cache: "no-store" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Gagal mengambil data produk");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengambil data produk");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [query]);

  return (
    <main className="shell">
      <Sidebar active="produk" />

      <section className="content">
        <header className="topbar">
          <div>
            <div className="eyebrow">WARKOP KUSUMA</div>
            <h1>Analisis Produk</h1>
            <p>
              Pantau performa kategori, margin keuntungan, dan pergerakan tiap menu.
            </p>
          </div>
          <button
            className="icon-button"
            onClick={load}
            type="button"
            aria-label="Refresh data"
            suppressHydrationWarning
          >
            <RefreshCw size={18} />
          </button>
        </header>

        <section className="filter-card">
          <div className="filter-title">
            <CalendarDays size={18} />
            Filter Produk
          </div>
          <div className="filters">
            <label>
              Dari
              <input
                type="date"
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              Sampai
              <input
                type="date"
                min={start}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
            <label>
              Kategori
              <div className="select-wrap">
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  suppressHydrationWarning
                >
                  <option value="">Semua Kategori</option>
                  {(data?.categories || []).map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </div>
            </label>
            <label>
              Cari Produk
              <input
                type="text"
                placeholder="Nama menu..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="text-input"
              />
            </label>
          </div>
        </section>

        {error && <div className="error">{error}</div>}

        <section className="kpi-grid">
          <Kpi
            title="Produk Terjual"
            value={`${num(data?.kpi.active_products)} menu`}
            accent="blue"
          />
          <Kpi
            title="Total Qty Terjual"
            value={num(data?.kpi.qty)}
            accent="red"
          />
          <Kpi
            title="Total Revenue Produk"
            value={money(data?.kpi.revenue)}
            accent="navy"
          />
          <Kpi
            title="Total Profit (Margin)"
            value={money(data?.kpi.profit)}
            sub={`Margin ${(data?.kpi.margin || 0).toFixed(1)}%`}
            accent="blue"
          />
        </section>

        <div className="section-head">
          <h2>Performa &amp; Profitabilitas Produk</h2>
          <p>{loading ? "Memuat data..." : "Perbandingan kategori, profit, dan matriks penjualan"}</p>
        </div>

        <section className="chart-grid">
          <article className="chart-card wide">
            <div className="chart-title">Trend Revenue per Kategori</div>
            <CategoryTrendChart data={data?.trend || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Revenue &amp; Profit per Kategori</div>
            <CategoryBarChart data={data?.byCategory || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Komposisi Qty per Kategori</div>
            <CategoryPieChart data={data?.byCategory || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Top 10 Produk Berdasarkan Profit</div>
            <TopProfitProductChart data={data?.products || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Matriks Qty vs Profit (Kuadran Produk)</div>
            <ProductProfitScatterChart data={data?.products || []} />
          </article>
        </section>

        <div className="section-head" style={{ marginTop: 28 }}>
          <h2>Rincian Performa Produk</h2>
          <p>Menampilkan {data?.products.length || 0} produk pada periode terpilih</p>
        </div>

        <section className="chart-card table-card">
          {!data?.products.length ? (
            <div className="empty-table">Belum ada data produk pada periode ini.</div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Produk</th>
                    <th>Kategori</th>
                    <th className="num">Qty</th>
                    <th className="num">Revenue</th>
                    <th className="num">HPP</th>
                    <th className="num">Profit</th>
                    <th className="num">Margin</th>
                    <th className="num">Stok</th>
                  </tr>
                </thead>
                <tbody>
                  {data.products.map((row) => (
                    <tr key={row.product_name}>
                      <td><strong>{row.product_name}</strong></td>
                      <td><span className="tag">{row.category}</span></td>
                      <td className="num">{num(row.qty)}</td>
                      <td className="num">{money(row.revenue)}</td>
                      <td className="num">{money(row.total_cost)}</td>
                      <td className="num">{money(row.profit)}</td>
                      <td className="num">{row.margin.toFixed(1)}%</td>
                      <td className="num">
                        {row.stock_qty !== null ? num(row.stock_qty) : "-"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <footer>© {new Date().getFullYear()} Warkop Kusuma · Analytics Dashboard</footer>
      </section>

      <style jsx global>{`
        .text-input {
          height: 38px;
          border: 1px solid var(--line);
          border-radius: 8px;
          padding: 0 10px;
          color: var(--ink);
          background: #fff;
          min-width: 180px;
        }
        .kpi-sub {
          margin-top: 6px;
          font-size: 12px;
          color: var(--muted);
          font-weight: 600;
        }
        .chart-tooltip {
          display: grid;
          gap: 4px;
          padding: 9px 11px;
          border: 1px solid var(--line);
          border-radius: 8px;
          background: #fff;
          font-size: 11px;
        }
        .table-card {
          padding: 0;
          overflow: hidden;
        }
        .table-scroll {
          overflow-x: auto;
        }
        table {
          width: 100%;
          border-collapse: collapse;
          min-width: 760px;
        }
        th, td {
          padding: 12px 16px;
          border-bottom: 1px solid var(--line);
          text-align: left;
          white-space: nowrap;
          font-size: 12px;
        }
        th {
          color: var(--muted);
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.04em;
          background: #fafbfc;
        }
        th.num, td.num {
          text-align: right;
        }
        .tag {
          display: inline-block;
          padding: 3px 9px;
          border-radius: 999px;
          background: #eef4ff;
          color: var(--blue);
          font-size: 11px;
          font-weight: 600;
        }
        .empty-table {
          padding: 34px 20px;
          text-align: center;
          color: var(--muted);
          font-size: 13px;
        }
      `}</style>
    </main>
  );
}

function Kpi({
  title,
  value,
  sub,
  accent,
}: {
  title: string;
  value: string;
  sub?: string;
  accent: string;
}) {
  return (
    <div className={`kpi ${accent}`}>
      <span>{title}</span>
      <strong>{value}</strong>
      {sub && <div className="kpi-sub">{sub}</div>}
      <div className="kpi-line" />
    </div>
  );
}
