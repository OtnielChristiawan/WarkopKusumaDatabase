"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronDown, Lightbulb, RefreshCw } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import {
  RfmAvgMetricsChart,
  RfmRevenuePieChart,
  RfmScatterChart,
  RfmSegmentBarChart,
} from "@/components/Charts";

const money = (v: number | string | null | undefined) =>
  "Rp " +
  Number(v || 0).toLocaleString("id-ID", {
    maximumFractionDigits: 0,
  });

const num = (v: number | string | null | undefined) =>
  Number(v || 0).toLocaleString("id-ID", { maximumFractionDigits: 1 });

type SegmentRow = {
  segment: string;
  customer_count: number;
  customer_share: number;
  avg_recency: number;
  avg_frequency: number;
  avg_monetary: number;
  total_revenue: number;
  revenue_share: number;
  description: string;
  action: string;
};

type CustomerRow = {
  customer_key: number;
  customer_name: string;
  customer_type: string;
  recency_days: number;
  frequency: number;
  monetary: number;
  last_order_date: string;
  r_score: number;
  f_score: number;
  m_score: number;
  rfm_code: string;
  segment: string;
};

type RfmResponse = {
  kpi: {
    total_customers: number;
    total_revenue: number;
    avg_recency: number;
    avg_frequency: number;
    avg_monetary: number;
    at_risk_count: number;
  };
  coverage: {
    identified_orders: number;
    walkin_orders: number;
    identified_revenue: number;
    walkin_revenue: number;
  };
  segments: SegmentRow[];
  insights: string[];
  customers: CustomerRow[];
};

const SEGMENT_BADGE: Record<string, string> = {
  Champions: "seg-champ",
  "Loyal Customers": "seg-loyal",
  "Potential Loyalist": "seg-pot",
  "Need Attention": "seg-need",
  "At Risk": "seg-risk",
  Hibernating: "seg-hib",
};

export default function RfmPage() {
  const [start, setStart] = useState("2025-08-12");
  const [end, setEnd] = useState("2026-09-30");
  const [segment, setSegment] = useState("");

  const [data, setData] = useState<RfmResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const query = useMemo(
    () =>
      `/api/rfm?start=${start}&end=${end}&segment=${encodeURIComponent(segment)}`,
    [start, end, segment]
  );

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(query, { cache: "no-store" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Gagal mengambil data RFM");
      setData(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengambil data RFM");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [query]);

  return (
    <main className="shell">
      <Sidebar active="rfm" />

      <section className="content">
        <header className="topbar">
          <div>
            <div className="eyebrow">ANALYTICS &amp; INSIGHTS · RFM</div>
            <h1>Segmentasi Pelanggan (RFM)</h1>
            <p>
              Analisis Recency, Frequency, dan Monetary untuk memahami perilaku pelanggan dan strategi retensi.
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
            Filter Analisis RFM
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
              Sampai (Tanggal Referensi)
              <input
                type="date"
                min={start}
                value={end}
                onChange={(e) => setEnd(e.target.value)}
              />
            </label>
            <label>
              Segmen Pelanggan
              <div className="select-wrap">
                <select
                  value={segment}
                  onChange={(e) => setSegment(e.target.value)}
                  suppressHydrationWarning
                >
                  <option value="">Semua Segmen</option>
                  {(data?.segments || []).map((s) => (
                    <option key={s.segment} value={s.segment}>
                      {s.segment} ({s.customer_count})
                    </option>
                  ))}
                </select>
                <ChevronDown size={15} />
              </div>
            </label>
          </div>
        </section>

        {error && <div className="error">{error}</div>}

        <section className="kpi-grid">
          <Kpi
            title="Pelanggan Teridentifikasi"
            value={`${num(data?.kpi.total_customers)} orang`}
            sub={`${num(data?.coverage.identified_orders)} order terdata`}
            accent="blue"
          />
          <Kpi
            title="Rata-rata Recency"
            value={`${num(data?.kpi.avg_recency)} hari`}
            sub="Sejak transaksi terakhir"
            accent="navy"
          />
          <Kpi
            title="Rata-rata Frequency"
            value={`${num(data?.kpi.avg_frequency)}x`}
            sub={`Avg Monetary ${money(data?.kpi.avg_monetary)}`}
            accent="blue"
          />
          <Kpi
            title="Pelanggan At Risk"
            value={`${num(data?.kpi.at_risk_count)} orang`}
            sub="Butuh win-back campaign"
            accent="red"
          />
        </section>

        {/* TEMUAN UTAMA */}
        {!!data?.insights.length && (
          <section className="chart-card insight-card" style={{ marginBottom: 24 }}>
            <div className="filter-title" style={{ marginBottom: 10 }}>
              <Lightbulb size={18} color="#c62828" />
              Temuan Utama (Key Insights)
            </div>
            <ul className="insight-list">
              {data.insights.map((text, idx) => (
                <li key={idx}>{text}</li>
              ))}
            </ul>
            <p className="coverage-note">
              Catatan pembersihan data: Dari total transaksi pada periode ini,{" "}
              <strong>{num(data.coverage.identified_orders)} order</strong> memiliki{" "}
              <code>customer_key</code> teridentifikasi ({money(data.coverage.identified_revenue)}) dan dianalisis dalam model RFM, sedangkan{" "}
              <strong>{num(data.coverage.walkin_orders)} order</strong> walk-in/anonim dipisahkan agar tidak mendistorsi skor pelanggan.
            </p>
          </section>
        )}

        <div className="section-head">
          <h2>Visualisasi Segmen RFM</h2>
          <p>{loading ? "Memuat model RFM..." : "Distribusi segmen, kontribusi omzet, dan peta perilaku pelanggan"}</p>
        </div>

        <section className="chart-grid">
          <article className="chart-card">
            <div className="chart-title">Jumlah Pelanggan per Segmen</div>
            <RfmSegmentBarChart data={data?.segments || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Kontribusi Belanja Customer per Segmen</div>
            <RfmRevenuePieChart data={data?.segments || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Peta Recency vs Monetary (Ukuran = Frequency)</div>
            <RfmScatterChart data={data?.customers || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Rata-rata Nilai Belanja (Monetary) per Segmen</div>
            <RfmAvgMetricsChart data={data?.segments || []} />
          </article>
        </section>

        {/* KARAKTERISTIK & REKOMENDASI */}
        <div className="section-head" style={{ marginTop: 28 }}>
          <h2>Karakteristik Segmen &amp; Rekomendasi Tindakan</h2>
          <p>Ringkasan metrik rata-rata R-F-M dan strategi pemasaran per segmen</p>
        </div>

        <section className="chart-card table-card" style={{ marginBottom: 28 }}>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Segmen</th>
                  <th className="num">Pelanggan</th>
                  <th className="num">Avg Recency</th>
                  <th className="num">Avg Freq</th>
                  <th className="num">Avg Monetary</th>
                  <th className="num">Share Belanja Customer</th>
                  <th>Rekomendasi Strategi Pemasaran</th>
                </tr>
              </thead>
              <tbody>
                {(data?.segments || []).map((s) => (
                  <tr key={s.segment}>
                    <td>
                      <span className={`seg-badge ${SEGMENT_BADGE[s.segment] || ""}`}>
                        {s.segment}
                      </span>
                    </td>
                    <td className="num">
                      {s.customer_count} ({s.customer_share.toFixed(1)}%)
                    </td>
                    <td className="num">{s.avg_recency.toFixed(0)} hr</td>
                    <td className="num">{s.avg_frequency.toFixed(1)}x</td>
                    <td className="num">{money(s.avg_monetary)}</td>
                    <td className="num"><strong>{s.revenue_share.toFixed(1)}%</strong></td>
                    <td className="strategy-cell">
                      <strong>{s.description}</strong>
                      <span>{s.action}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* DAFTAR PELANGGAN */}
        <div className="section-head">
          <h2>Daftar Pelanggan &amp; Skor RFM</h2>
          <p>Menampilkan {data?.customers.length || 0} pelanggan teridentifikasi</p>
        </div>

        <section className="chart-card table-card">
          {!data?.customers.length ? (
            <div className="empty-table">Belum ada data pelanggan pada periode ini.</div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Nama Pelanggan</th>
                    <th>Segmen</th>
                    <th>Skor RFM</th>
                    <th className="num">Recency (Hari)</th>
                    <th className="num">Frequency</th>
                    <th className="num">Monetary</th>
                    <th>Order Terakhir</th>
                  </tr>
                </thead>
                <tbody>
                  {data.customers.map((c) => (
                    <tr key={c.customer_key}>
                      <td><strong>{c.customer_name}</strong></td>
                      <td>
                        <span className={`seg-badge ${SEGMENT_BADGE[c.segment] || ""}`}>
                          {c.segment}
                        </span>
                      </td>
                      <td><code>{c.rfm_code}</code></td>
                      <td className="num">{c.recency_days} hr</td>
                      <td className="num">{c.frequency}x</td>
                      <td className="num"><strong>{money(c.monetary)}</strong></td>
                      <td>{c.last_order_date}</td>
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
        .kpi-sub {
          margin-top: 6px;
          font-size: 12px;
          color: var(--muted);
          font-weight: 600;
        }
        .insight-list {
          margin: 0 0 10px;
          padding-left: 18px;
          display: grid;
          gap: 7px;
          font-size: 13px;
          line-height: 1.5;
        }
        .coverage-note {
          margin: 10px 0 0;
          padding-top: 10px;
          border-top: 1px solid var(--line);
          font-size: 12px;
          color: var(--muted);
          line-height: 1.5;
        }
        .coverage-note code {
          background: #f1f5f9;
          padding: 1px 5px;
          border-radius: 4px;
          color: var(--navy);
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
          min-width: 780px;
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
        .strategy-cell {
          white-space: normal;
          min-width: 260px;
          max-width: 380px;
          line-height: 1.45;
        }
        .strategy-cell strong {
          display: block;
          color: var(--navy);
          margin-bottom: 2px;
        }
        .strategy-cell span {
          color: var(--muted);
        }
        .seg-badge {
          display: inline-block;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 700;
          background: #eef4ff;
          color: var(--blue);
        }
        .seg-champ { background: #e8f1ff; color: var(--blue); }
        .seg-loyal { background: #eaf7ef; color: #157347; }
        .seg-pot { background: #f0f4fa; color: var(--navy); }
        .seg-need { background: #fff7e6; color: #b45309; }
        .seg-risk { background: #fdecec; color: var(--red); }
        .seg-hib { background: #f1f5f9; color: #64748b; }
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
