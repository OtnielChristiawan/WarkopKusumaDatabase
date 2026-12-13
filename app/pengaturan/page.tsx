"use client";

import { useEffect, useState } from "react";
import { Database, RefreshCw } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";

const num = (v: number | string | null | undefined) =>
  Number(v || 0).toLocaleString("id-ID");

type SettingsResponse = {
  connection: {
    status: string;
    provider: string;
    latencyMs: number;
  };
  tables: {
    name: string;
    role: string;
    rows: number;
    range: string;
    lastLoad: string;
  }[];
  summary: {
    salesRows: number;
    uniqueOrders: number;
    financeRows: number;
    productCount: number;
  };
};

export default function PengaturanPage() {
  const [data, setData] = useState<SettingsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/settings", { cache: "no-store" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Gagal memeriksa koneksi database");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memeriksa koneksi database");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  return (
    <main className="shell">
      <Sidebar active="pengaturan" />

      <section className="content">
        <header className="topbar">
          <div>
            <div className="eyebrow">WARKOP KUSUMA</div>
            <h1>Pengaturan &amp; Status Data</h1>
            <p>
              Informasi koneksi data warehouse, cakupan tanggal, dan definisi metrik.
            </p>
          </div>
          <button
            className="icon-button"
            onClick={load}
            type="button"
            aria-label="Refresh status"
            suppressHydrationWarning
          >
            <RefreshCw size={18} />
          </button>
        </header>

        {error && <div className="error">{error}</div>}

        <section className="kpi-grid">
          <div className="kpi blue">
            <span>Status Database</span>
            <strong>{loading ? "Memeriksa..." : data?.connection.status || "Error"}</strong>
            <div className="kpi-sub">
              {data ? `${data.connection.provider} · ${data.connection.latencyMs} ms` : "-"}
            </div>
            <div className="kpi-line" />
          </div>

          <div className="kpi red">
            <span>Baris Penjualan</span>
            <strong>{num(data?.summary.salesRows)}</strong>
            <div className="kpi-sub">{num(data?.summary.uniqueOrders)} order unik</div>
            <div className="kpi-line" />
          </div>

          <div className="kpi navy">
            <span>Catatan Keuangan</span>
            <strong>{num(data?.summary.financeRows)}</strong>
            <div className="kpi-sub">Tabel fact_finance</div>
            <div className="kpi-line" />
          </div>

          <div className="kpi blue">
            <span>Master Produk</span>
            <strong>{num(data?.summary.productCount)}</strong>
            <div className="kpi-sub">Tabel dim_product</div>
            <div className="kpi-line" />
          </div>
        </section>

        <div className="section-head">
          <h2>Inventaris Data Warehouse</h2>
          <p>Ringkasan tabel Star Schema yang aktif digunakan oleh dashboard</p>
        </div>

        <section className="chart-card table-card" style={{ marginBottom: 26 }}>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Nama Tabel</th>
                  <th>Fungsi</th>
                  <th className="num">Jumlah Baris</th>
                  <th>Rentang Tanggal</th>
                  <th>Terakhir Dimuat</th>
                </tr>
              </thead>
              <tbody>
                {(data?.tables || []).map((t) => (
                  <tr key={t.name}>
                    <td><strong>{t.name}</strong></td>
                    <td>{t.role}</td>
                    <td className="num">{num(t.rows)}</td>
                    <td>{t.range}</td>
                    <td>{t.lastLoad}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="chart-card">
          <div className="filter-title" style={{ marginBottom: 10 }}>
            <Database size={18} />
            Definisi Metrik Dashboard
          </div>
          <ul className="metric-list">
            <li>
              <strong>Revenue Bersih:</strong> <code>SUM(amount + rounded_amount)</code> dari <code>fact_sales</code> dengan <code>transaction_type &lt;&gt; &apos;REFUND&apos;</code>.
            </li>
            <li>
              <strong>Total Diskon:</strong> <code>SUM(prorate_discount_billing)</code>, termasuk pemisahan kategori voucher <code>DISC_OPS</code> dan <code>DISC_NON_OPS</code>.
            </li>
            <li>
              <strong>Profit &amp; Margin Produk:</strong> <code>SUM(profit)</code> dan <code>profit / revenue × 100%</code> berdasarkan <code>fact_sales</code> &amp; <code>dim_product</code>.
            </li>
            <li>
              <strong>Segmentasi RFM:</strong> Recency (selisih hari dari order terakhir ke tanggal referensi), Frequency (jumlah <code>order_no</code> unik), dan Monetary (<code>SUM(amount + rounded_amount)</code>) pada pelanggan dengan <code>customer_key</code> teridentifikasi.
            </li>
          </ul>
        </section>

        <footer>© {new Date().getFullYear()} Warkop Kusuma · Analytics Dashboard</footer>
      </section>

      <style jsx global>{`
        .kpi-sub {
          margin-top: 6px;
          font-size: 12px;
          color: var(--muted);
          font-weight: 600;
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
          min-width: 680px;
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
        .metric-list {
          margin: 0;
          padding-left: 18px;
          display: grid;
          gap: 10px;
          font-size: 13px;
          color: var(--ink);
          line-height: 1.5;
        }
        .metric-list code {
          background: #f1f5f9;
          padding: 2px 6px;
          border-radius: 5px;
          font-size: 12px;
          color: var(--navy);
        }
      `}</style>
    </main>
  );
}
