import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const today = new Date().toISOString().slice(0, 10);
  const start = params.get("start") || `${new Date().getFullYear()}-01-01`;
  const end = params.get("end") || today;
  const category = params.get("category") || "";
  const search = (params.get("search") || "").trim();

  if (start > end) {
    return NextResponse.json(
      { success: false, error: "Tanggal awal tidak boleh setelah tanggal akhir." },
      { status: 400 }
    );
  }

  const filters = [
    "s.order_date >= $1::date",
    "s.order_date < ($2::date + INTERVAL '1 day')",
    "s.transaction_type <> 'REFUND'",
  ];
  const values: string[] = [start, end];

  if (category) {
    values.push(category);
    filters.push(`COALESCE(NULLIF(TRIM(p.category), ''), 'DLL') = $${values.length}`);
  }

  if (search) {
    values.push(`%${search}%`);
    filters.push(
      `COALESCE(p.product_name, s.item_name, 'UNKNOWN') ILIKE $${values.length}`
    );
  }

  const where = filters.join(" AND ");
  let client;

  try {
    client = await pool.connect();

    const [categoriesRes, kpiRes, byCategoryRes, productsRes, trendRes] =
      await Promise.all([
        client.query(`
          SELECT DISTINCT COALESCE(NULLIF(TRIM(category), ''), 'DLL') AS category
          FROM dim_product
          ORDER BY category
        `),
        client.query(
          `
          SELECT
            COUNT(DISTINCT COALESCE(p.product_name, s.item_name, 'UNKNOWN')) AS active_products,
            COALESCE(SUM(s.qty), 0) AS qty,
            COALESCE(SUM(s.amount + s.rounded_amount), 0) AS revenue,
            COALESCE(SUM(s.total_cost), 0) AS total_cost,
            COALESCE(SUM(s.profit), 0) AS profit
          FROM fact_sales s
          LEFT JOIN dim_product p ON s.product_key = p.product_key
          WHERE ${where}
          `,
          values
        ),
        client.query(
          `
          SELECT
            COALESCE(NULLIF(TRIM(p.category), ''), 'DLL') AS category,
            COALESCE(SUM(s.qty), 0) AS qty,
            COALESCE(SUM(s.amount + s.rounded_amount), 0) AS revenue,
            COALESCE(SUM(s.profit), 0) AS profit
          FROM fact_sales s
          LEFT JOIN dim_product p ON s.product_key = p.product_key
          WHERE ${where}
          GROUP BY COALESCE(NULLIF(TRIM(p.category), ''), 'DLL')
          ORDER BY revenue DESC
          `,
          values
        ),
        client.query(
          `
          SELECT
            COALESCE(p.product_name, s.item_name, 'UNKNOWN') AS product_name,
            COALESCE(NULLIF(TRIM(MAX(p.category)), ''), 'DLL') AS category,
            COALESCE(SUM(s.qty), 0) AS qty,
            COALESCE(SUM(s.amount + s.rounded_amount), 0) AS revenue,
            COALESCE(SUM(s.total_cost), 0) AS total_cost,
            COALESCE(SUM(s.profit), 0) AS profit,
            MAX(sp.stock_qty) AS stock_qty
          FROM fact_sales s
          LEFT JOIN dim_product p ON s.product_key = p.product_key
          LEFT JOIN silver_products sp
            ON LOWER(TRIM(COALESCE(p.product_name, s.item_name))) = LOWER(TRIM(sp.product_name))
          WHERE ${where}
          GROUP BY COALESCE(p.product_name, s.item_name, 'UNKNOWN')
          ORDER BY profit DESC
          `,
          values
        ),
        client.query(
          `
          SELECT
            TO_CHAR(s.order_date, 'YYYY-MM-DD') AS date,
            COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM(p.category), ''), 'DLL') = 'Minuman' THEN s.amount + s.rounded_amount ELSE 0 END), 0) AS minuman,
            COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM(p.category), ''), 'DLL') = 'Makanan' THEN s.amount + s.rounded_amount ELSE 0 END), 0) AS makanan,
            COALESCE(SUM(CASE WHEN COALESCE(NULLIF(TRIM(p.category), ''), 'DLL') NOT IN ('Minuman', 'Makanan') THEN s.amount + s.rounded_amount ELSE 0 END), 0) AS dll
          FROM fact_sales s
          LEFT JOIN dim_product p ON s.product_key = p.product_key
          WHERE ${where}
          GROUP BY s.order_date
          ORDER BY s.order_date
          `,
          values
        ),
      ]);

    const k = kpiRes.rows[0] || {};
    const revenue = Number(k.revenue || 0);
    const profit = Number(k.profit || 0);
    const margin = revenue > 0 ? (profit / revenue) * 100 : 0;

    const products = productsRes.rows.map((row) => {
      const rev = Number(row.revenue || 0);
      const prof = Number(row.profit || 0);
      return {
        product_name: row.product_name,
        category: row.category,
        qty: Number(row.qty || 0),
        revenue: rev,
        total_cost: Number(row.total_cost || 0),
        profit: prof,
        margin: rev > 0 ? (prof / rev) * 100 : 0,
        stock_qty: row.stock_qty !== null ? Number(row.stock_qty) : null,
      };
    });

    return NextResponse.json({
      success: true,
      categories: categoriesRes.rows.map((r) => r.category),
      kpi: {
        active_products: Number(k.active_products || 0),
        qty: Number(k.qty || 0),
        revenue,
        total_cost: Number(k.total_cost || 0),
        profit,
        margin,
      },
      byCategory: byCategoryRes.rows.map((r) => ({
        category: r.category,
        qty: Number(r.qty || 0),
        revenue: Number(r.revenue || 0),
        profit: Number(r.profit || 0),
      })),
      products,
      trend: trendRes.rows.map((r) => ({
        date: r.date,
        minuman: Number(r.minuman || 0),
        makanan: Number(r.makanan || 0),
        dll: Number(r.dll || 0),
      })),
    });
  } catch (error: any) {
    console.error("Products API Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Database error" },
      { status: 500 }
    );
  } finally {
    if (client) client.release();
  }
}
