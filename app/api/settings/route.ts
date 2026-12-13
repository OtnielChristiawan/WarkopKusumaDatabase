import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export async function GET() {
  const startedAt = Date.now();
  let client;

  try {
    client = await pool.connect();

    const [salesMeta, financeMeta, dimsMeta] = await Promise.all([
      client.query(`
        SELECT
          COUNT(*)::int AS row_count,
          COUNT(DISTINCT order_no)::int AS order_count,
          TO_CHAR(MIN(order_date), 'YYYY-MM-DD') AS min_date,
          TO_CHAR(MAX(order_date), 'YYYY-MM-DD') AS max_date,
          TO_CHAR(MAX(load_date), 'YYYY-MM-DD HH24:MI') AS last_load
        FROM fact_sales
      `),
      client.query(`
        SELECT
          COUNT(*)::int AS row_count,
          TO_CHAR(MIN(transaction_date), 'YYYY-MM-DD') AS min_date,
          TO_CHAR(MAX(transaction_date), 'YYYY-MM-DD') AS max_date,
          TO_CHAR(MAX(load_date), 'YYYY-MM-DD HH24:MI') AS last_load
        FROM fact_finance
      `),
      client.query(`
        SELECT
          (SELECT COUNT(*)::int FROM dim_product) AS products,
          (SELECT COUNT(*)::int FROM dim_payment) AS payments,
          (SELECT COUNT(*)::int FROM dim_customer) AS customers,
          (SELECT COUNT(*)::int FROM dim_voucher) AS vouchers,
          (SELECT COUNT(*)::int FROM dim_date) AS dates
      `),
    ]);

    const latencyMs = Date.now() - startedAt;
    const s = salesMeta.rows[0] || {};
    const f = financeMeta.rows[0] || {};
    const d = dimsMeta.rows[0] || {};

    return NextResponse.json({
      success: true,
      connection: {
        status: "Terhubung",
        provider: "PostgreSQL (Supabase)",
        latencyMs,
      },
      tables: [
        {
          name: "fact_sales",
          role: "Fakta Penjualan & Refund",
          rows: Number(s.row_count || 0),
          range: s.min_date && s.max_date ? `${s.min_date} s/d ${s.max_date}` : "-",
          lastLoad: s.last_load || "-",
        },
        {
          name: "fact_finance",
          role: "Fakta Arus Kas (Income & Expense)",
          rows: Number(f.row_count || 0),
          range: f.min_date && f.max_date ? `${f.min_date} s/d ${f.max_date}` : "-",
          lastLoad: f.last_load || "-",
        },
        { name: "dim_product", role: "Master Produk & Kategori", rows: Number(d.products || 0), range: "-", lastLoad: "-" },
        { name: "dim_payment", role: "Metode Pembayaran", rows: Number(d.payments || 0), range: "-", lastLoad: "-" },
        { name: "dim_customer", role: "Master Pelanggan", rows: Number(d.customers || 0), range: "-", lastLoad: "-" },
        { name: "dim_voucher", role: "Master Voucher Diskon", rows: Number(d.vouchers || 0), range: "-", lastLoad: "-" },
        { name: "dim_date", role: "Kalender Dimensi", rows: Number(d.dates || 0), range: "-", lastLoad: "-" },
      ],
      summary: {
        salesRows: Number(s.row_count || 0),
        uniqueOrders: Number(s.order_count || 0),
        financeRows: Number(f.row_count || 0),
        productCount: Number(d.products || 0),
      },
    });
  } catch (error: any) {
    console.error("Settings API Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Database error" },
      { status: 500 }
    );
  } finally {
    if (client) client.release();
  }
}
