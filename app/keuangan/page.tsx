"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, ChevronDown, RefreshCw } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import {
  CashflowTrendChart,
  ExpenseCategoryChart,
  IncomeSourceChart,
  PaymentChart,
  VoucherDiscountChart,
} from "@/components/Charts";

const money = (v: number | string | null | undefined) =>
  "Rp " +
  Number(v || 0).toLocaleString("id-ID", {
    maximumFractionDigits: 0,
  });

type LedgerRow = {
  finance_key: number;
  date: string;
  flow_type: string;
  category: string;
  sub_type: string;
  payment_type: string;
  notes: string;
  subnote: string;
  amount: number;
};

type FinanceResponse = {
  range: { start: string; end: string };
  subTypes: string[];
  kpi: {
    income: number;
    expense: number;
    netCashflow: number;
    opsExpense: number;
    opsRatio: number;
  };
  trend: { date: string; income: number; expense: number; net: number }[];
  expenseCategories: { category: string; total: number }[];
  incomeSources: { category: string; total: number }[];
  vouchers: { voucher_category: string; discount: number; orders: number }[];
  payments: { payment_type: string; revenue: number }[];
  ledger: LedgerRow[];
};

export default function KeuanganPage() {
  const [start, setStart] = useState("");
  const [end, setEnd] = useState("");
  const [flowType, setFlowType] = useState("");
  const [subType, setSubType] = useState("");

  const [data, setData] = useState<FinanceResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const query = useMemo(() => {
    const qs = new URLSearchParams();
    if (start) qs.set("start", start);
    if (end) qs.set("end", end);
    if (flowType) qs.set("flowType", flowType);
    if (subType) qs.set("subType", subType);
    return `/api/finance?${qs.toString()}`;
  }, [start, end, flowType, subType]);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch(query, { cache: "no-store" });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Gagal mengambil data keuangan");
      setData(json);
      if (!start && json.range?.start) setStart(json.range.start);
      if (!end && json.range?.end) setEnd(json.range.end);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengambil data keuangan");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [query]);

  return (
    <main className="shell">
      <Sidebar active="keuangan" />

      <section className="content">
        <header className="topbar">
          <div>
            <div className="eyebrow">WARKOP KUSUMA</div>
            <h1>Keuangan &amp; Arus Kas</h1>
            <p>
              Pantau pemasukan, pengeluaran operasional, dampak voucher, dan buku kas.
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
            Filter Keuangan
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
              Tipe Arus
              <div className="select-wrap">
                <select
                  value={flowType}
                  onChange={(e) => setFlowType(e.target.value)}
                  suppressHydrationWarning
                >
                  <option value="">Semua Arus</option>
                  <option value="INCOME">Pemasukan (INCOME)</option>
                  <option value="EXPENSE">Pengeluaran (EXPENSE)</option>
                </select>
                <ChevronDown size={15} />
              </div>
            </label>
            <label>
              Sub-Tipe
              <div className="select-wrap">
                <select
                  value={subType}
                  onChange={(e) => setSubType(e.target.value)}
                  suppressHydrationWarning
                >
                  <option value="">Semua Sub-Tipe</option>
                  {(data?.subTypes || []).map((st) => (
                    <option key={st} value={st}>
                      {st}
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
            title="Total Pemasukan"
            value={money(data?.kpi.income)}
            accent="blue"
          />
          <Kpi
            title="Total Pengeluaran"
            value={money(data?.kpi.expense)}
            accent="red"
          />
          <Kpi
            title="Net Cashflow"
            value={money(data?.kpi.netCashflow)}
            accent="navy"
          />
          <Kpi
            title="Biaya Operasional"
            value={money(data?.kpi.opsExpense)}
            sub={`${(data?.kpi.opsRatio || 0).toFixed(1)}% dari total pengeluaran`}
            accent="red"
          />
        </section>

        <div className="section-head">
          <h2>Analisis Arus Kas &amp; Biaya</h2>
          <p>{loading ? "Memuat data..." : "Ringkasan kas masuk, kas keluar, dan penggunaan voucher"}</p>
        </div>

        <section className="chart-grid">
          <article className="chart-card wide">
            <div className="chart-title">Trend Pemasukan vs Pengeluaran (Cashflow)</div>
            <CashflowTrendChart data={data?.trend || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Pengeluaran per Kategori</div>
            <ExpenseCategoryChart data={data?.expenseCategories || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Komposisi Sumber Pemasukan</div>
            <IncomeSourceChart data={data?.incomeSources || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Dampak Voucher Diskon (Operasional vs Non-Ops)</div>
            <VoucherDiscountChart data={data?.vouchers || []} />
          </article>

          <article className="chart-card">
            <div className="chart-title">Metode Pembayaran Penjualan</div>
            <PaymentChart data={data?.payments || []} />
          </article>
        </section>

        <div className="section-head" style={{ marginTop: 28 }}>
          <h2>Buku Kas (Mutasi Keuangan)</h2>
          <p>Menampilkan {data?.ledger.length || 0} catatan transaksi keuangan</p>
        </div>

        <section className="chart-card table-card">
          {!data?.ledger.length ? (
            <div className="empty-table">Belum ada catatan keuangan pada periode ini.</div>
          ) : (
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Tanggal</th>
                    <th>Arus</th>
                    <th>Kategori</th>
                    <th>Sub-Tipe</th>
                    <th>Metode</th>
                    <th>Catatan</th>
                    <th className="num">Nominal</th>
                  </tr>
                </thead>
                <tbody>
                  {data.ledger.map((row) => (
                    <tr key={row.finance_key}>
                      <td>{row.date}</td>
                      <td>
                        <span
                          className={`flow-tag ${
                            row.flow_type === "INCOME" ? "in" : "out"
                          }`}
                        >
                          {row.flow_type}
                        </span>
                      </td>
                      <td><strong>{row.category}</strong></td>
                      <td>{row.sub_type}</td>
                      <td>{row.payment_type}</td>
                      <td className="notes-cell">
                        {row.notes}
                        {row.subnote ? ` (${row.subnote})` : ""}
                      </td>
                      <td className="num">
                        <strong>{money(row.amount)}</strong>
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
          min-width: 820px;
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
        .notes-cell {
          white-space: normal;
          min-width: 200px;
          max-width: 340px;
          color: var(--muted);
        }
        .flow-tag {
          display: inline-block;
          padding: 3px 9px;
          border-radius: 999px;
          font-size: 11px;
          font-weight: 700;
        }
        .flow-tag.in {
          background: #e8f1ff;
          color: var(--blue);
        }
        .flow-tag.out {
          background: #fdecec;
          color: var(--red);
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
