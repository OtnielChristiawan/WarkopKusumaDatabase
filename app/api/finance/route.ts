import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  let start = params.get("start") || "";
  let end = params.get("end") || "";
  const flowType = params.get("flowType") || "";
  const subType = params.get("subType") || "";

  let client;

  try {
    client = await pool.connect();

    // Jika start/end belum diisi, otomatis ambil bulan terakhir yang punya data di fact_finance
    if (!start || !end) {
      const rangeRes = await client.query(`
        SELECT
          TO_CHAR(DATE_TRUNC('month', MAX(transaction_date)), 'YYYY-MM-DD') AS month_start,
          TO_CHAR((DATE_TRUNC('month', MAX(transaction_date)) + INTERVAL '1 month - 1 day'), 'YYYY-MM-DD') AS month_end
        FROM fact_finance
      `);
      const row = rangeRes.rows[0];
      const fallbackStart = `${new Date().getFullYear()}-01-01`;
      const fallbackEnd = new Date().toISOString().slice(0, 10);
      start = start || row?.month_start || fallbackStart;
      end = end || row?.month_end || fallbackEnd;
    }

    if (start > end) {
      return NextResponse.json(
        { success: false, error: "Tanggal awal tidak boleh setelah tanggal akhir." },
        { status: 400 }
      );
    }

    const finFilters = [
      "f.transaction_date >= $1::date",
      "f.transaction_date < ($2::date + INTERVAL '1 day')",
    ];
    const finValues: string[] = [start, end];

    if (flowType) {
      finValues.push(flowType);
      finFilters.push(`f.flow_type = $${finValues.length}`);
    }
    if (subType) {
      finValues.push(subType);
      finFilters.push(`f.sub_type = $${finValues.length}`);
    }

    const finWhere = finFilters.join(" AND ");

    const [
      subTypesRes,
      kpiRes,
      trendRes,
      expenseCatRes,
      incomeCatRes,
      voucherRes,
      paymentRes,
      ledgerRes,
    ] = await Promise.all([
      client.query(`
        SELECT DISTINCT sub_type
        FROM fact_finance
        WHERE sub_type IS NOT NULL AND TRIM(sub_type) <> ''
        ORDER BY sub_type
      `),
      client.query(
        `
        SELECT
          COALESCE(SUM(CASE WHEN f.flow_type = 'INCOME' THEN f.amount ELSE 0 END), 0) AS income,
          COALESCE(SUM(CASE WHEN f.flow_type = 'EXPENSE' THEN f.amount ELSE 0 END), 0) AS expense,
          COALESCE(SUM(CASE WHEN f.flow_type = 'EXPENSE' AND f.sub_type = 'OPERASIONAL' THEN f.amount ELSE 0 END), 0) AS ops_expense
        FROM fact_finance f
        WHERE ${finWhere}
        `,
        finValues
      ),
      client.query(
        `
        SELECT
          TO_CHAR(f.transaction_date, 'YYYY-MM-DD') AS date,
          COALESCE(SUM(CASE WHEN f.flow_type = 'INCOME' THEN f.amount ELSE 0 END), 0) AS income,
          COALESCE(SUM(CASE WHEN f.flow_type = 'EXPENSE' THEN f.amount ELSE 0 END), 0) AS expense
        FROM fact_finance f
        WHERE ${finWhere}
        GROUP BY f.transaction_date
        ORDER BY f.transaction_date
        `,
        finValues
      ),
      client.query(
        `
        SELECT
          COALESCE(NULLIF(TRIM(f.transaction_category), ''), 'Lainnya') AS category,
          COALESCE(SUM(f.amount), 0) AS total
        FROM fact_finance f
        WHERE ${finWhere} AND f.flow_type = 'EXPENSE'
        GROUP BY COALESCE(NULLIF(TRIM(f.transaction_category), ''), 'Lainnya')
        ORDER BY total DESC
        `,
        finValues
      ),
      client.query(
        `
        SELECT
          COALESCE(NULLIF(TRIM(f.transaction_category), ''), 'Lainnya') AS category,
          COALESCE(SUM(f.amount), 0) AS total
        FROM fact_finance f
        WHERE ${finWhere} AND f.flow_type = 'INCOME'
        GROUP BY COALESCE(NULLIF(TRIM(f.transaction_category), ''), 'Lainnya')
        ORDER BY total DESC
        `,
        finValues
      ),
      client.query(
        `
        SELECT
          COALESCE(NULLIF(TRIM(v.voucher_category), ''), 'NO_DISCOUNT') AS voucher_category,
          COALESCE(SUM(s.prorate_discount_billing), 0) AS discount,
          COUNT(DISTINCT s.order_no) AS orders
        FROM fact_sales s
        LEFT JOIN dim_voucher v ON s.voucher_key = v.voucher_key
        WHERE s.order_date >= $1::date
          AND s.order_date < ($2::date + INTERVAL '1 day')
          AND s.transaction_type <> 'REFUND'
          AND s.prorate_discount_billing > 0
        GROUP BY COALESCE(NULLIF(TRIM(v.voucher_category), ''), 'NO_DISCOUNT')
        ORDER BY discount DESC
        `,
        [start, end]
      ),
      client.query(
        `
        SELECT
          COALESCE(NULLIF(TRIM(dp.payment_type), ''), 'Unknown') AS payment_type,
          COALESCE(SUM(s.amount + s.rounded_amount), 0) AS revenue
        FROM fact_sales s
        LEFT JOIN dim_payment dp ON s.payment_key = dp.payment_key
        WHERE s.order_date >= $1::date
          AND s.order_date < ($2::date + INTERVAL '1 day')
          AND s.transaction_type <> 'REFUND'
        GROUP BY COALESCE(NULLIF(TRIM(dp.payment_type), ''), 'Unknown')
        HAVING SUM(s.amount + s.rounded_amount) <> 0
        ORDER BY revenue DESC
        `,
        [start, end]
      ),
      client.query(
        `
        SELECT
          f.finance_key,
          TO_CHAR(f.transaction_date, 'YYYY-MM-DD') AS date,
          f.flow_type,
          COALESCE(f.transaction_category, '-') AS category,
          COALESCE(f.sub_type, '-') AS sub_type,
          COALESCE(NULLIF(TRIM(dp.payment_type), ''), '-') AS payment_type,
          COALESCE(f.notes, '') AS notes,
          COALESCE(f.subnote, '') AS subnote,
          COALESCE(f.amount, 0) AS amount
        FROM fact_finance f
        LEFT JOIN dim_payment dp ON f.payment_key = dp.payment_key
        WHERE ${finWhere}
        ORDER BY f.transaction_date DESC, f.finance_key DESC
        LIMIT 300
        `,
        finValues
      ),
    ]);

    const k = kpiRes.rows[0] || {};
    const income = Number(k.income || 0);
    const expense = Number(k.expense || 0);
    const opsExpense = Number(k.ops_expense || 0);
    const netCashflow = income - expense;

    return NextResponse.json({
      success: true,
      range: { start, end },
      subTypes: subTypesRes.rows.map((r) => r.sub_type),
      kpi: {
        income,
        expense,
        netCashflow,
        opsExpense,
        opsRatio: expense > 0 ? (opsExpense / expense) * 100 : 0,
      },
      trend: trendRes.rows.map((r) => {
        const inc = Number(r.income || 0);
        const exp = Number(r.expense || 0);
        return { date: r.date, income: inc, expense: exp, net: inc - exp };
      }),
      expenseCategories: expenseCatRes.rows.map((r) => ({
        category: r.category,
        total: Number(r.total || 0),
      })),
      incomeSources: incomeCatRes.rows.map((r) => ({
        category: r.category,
        total: Number(r.total || 0),
      })),
      vouchers: voucherRes.rows.map((r) => ({
        voucher_category: r.voucher_category,
        discount: Number(r.discount || 0),
        orders: Number(r.orders || 0),
      })),
      payments: paymentRes.rows.map((r) => ({
        payment_type: r.payment_type,
        revenue: Number(r.revenue || 0),
      })),
      ledger: ledgerRes.rows.map((r) => ({
        ...r,
        amount: Number(r.amount || 0),
      })),
    });
  } catch (error: any) {
    console.error("Finance API Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Database error" },
      { status: 500 }
    );
  } finally {
    if (client) client.release();
  }
}
