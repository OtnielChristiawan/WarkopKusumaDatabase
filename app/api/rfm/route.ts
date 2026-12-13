import { NextResponse } from "next/server";
import { pool } from "@/lib/db";

const SEGMENT_STRATEGY: Record<string, { desc: string; action: string }> = {
  Champions: {
    desc: "Pelanggan paling aktif, sering berkunjung, dan belanja tertinggi.",
    action: "Berikan reward eksklusif, kartu member VIP, atau early access menu baru.",
  },
  "Loyal Customers": {
    desc: "Pelanggan rutin dengan frekuensi dan nilai belanja konsisten.",
    action: "Tawarkan program poin loyalitas atau paket bundling minuman + makanan.",
  },
  "Potential Loyalist": {
    desc: "Pelanggan baru/baru kembali dengan recency bagus tapi frekuensi masih rendah.",
    action: "Kirim promo kunjungan kedua (diskon 10–15% atau gratis topping/snack).",
  },
  "Need Attention": {
    desc: "Pelanggan dengan aktivitas rata-rata yang mulai jarang berkunjung.",
    action: "Aktifkan kembali dengan promo jam sepi (happy hour) atau menu rekomendasi.",
  },
  "At Risk": {
    desc: "Dulu sering belanja/nilai tinggi, namun sudah lama tidak bertransaksi.",
    action: "Segera lakukan win-back campaign personal via WhatsApp/voucher khusus.",
  },
  Hibernating: {
    desc: "Sudah sangat lama tidak berkunjung dengan frekuensi dan belanja rendah.",
    action: "Kirim promo reaktivasi musiman dengan biaya akuisisi minimal.",
  },
};

const SEGMENT_ORDER = [
  "Champions",
  "Loyal Customers",
  "Potential Loyalist",
  "Need Attention",
  "At Risk",
  "Hibernating",
];

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const start = params.get("start") || "2025-08-12";
  const end = params.get("end") || "2026-09-30";
  const segmentFilter = params.get("segment") || "";

  if (start > end) {
    return NextResponse.json(
      { success: false, error: "Tanggal awal tidak boleh setelah tanggal akhir." },
      { status: 400 }
    );
  }

  let client;

  try {
    client = await pool.connect();

    const [rfmRes, coverageRes] = await Promise.all([
      client.query(
        `
        WITH base AS (
          SELECT
            c.customer_key,
            COALESCE(NULLIF(TRIM(c.customer_name), ''), 'Customer #' || c.customer_key::text) AS customer_name,
            COALESCE(NULLIF(TRIM(c.customer_type), ''), 'Guest') AS customer_type,
            GREATEST(($2::date - MAX(s.order_date)), 0)::int AS recency_days,
            COUNT(DISTINCT s.order_no)::int AS frequency,
            COALESCE(SUM(s.amount + s.rounded_amount), 0)::numeric AS monetary,
            TO_CHAR(MAX(s.order_date), 'YYYY-MM-DD') AS last_order_date
          FROM fact_sales s
          INNER JOIN dim_customer c ON s.customer_key = c.customer_key
          WHERE s.order_date >= $1::date
            AND s.order_date < ($2::date + INTERVAL '1 day')
            AND s.transaction_type <> 'REFUND'
          GROUP BY c.customer_key, c.customer_name, c.customer_type
        ),
        scored AS (
          SELECT
            *,
            NTILE(5) OVER (ORDER BY recency_days DESC, frequency ASC) AS r_score,
            NTILE(5) OVER (ORDER BY frequency ASC, recency_days DESC) AS f_score,
            NTILE(5) OVER (ORDER BY monetary ASC, frequency ASC) AS m_score
          FROM base
        ),
        segmented AS (
          SELECT
            *,
            CASE
              WHEN r_score >= 4 AND f_score >= 4 AND m_score >= 4 THEN 'Champions'
              WHEN r_score >= 3 AND f_score >= 3 THEN 'Loyal Customers'
              WHEN r_score >= 4 AND f_score <= 2 THEN 'Potential Loyalist'
              WHEN r_score <= 2 AND (f_score >= 3 OR m_score >= 3) THEN 'At Risk'
              WHEN r_score <= 2 AND f_score <= 2 AND m_score <= 2 THEN 'Hibernating'
              ELSE 'Need Attention'
            END AS segment
          FROM scored
        )
        SELECT *
        FROM segmented
        ORDER BY monetary DESC, frequency DESC
        `,
        [start, end]
      ),
      client.query(
        `
        SELECT
          COUNT(DISTINCT CASE WHEN customer_key IS NOT NULL THEN order_no END)::int AS identified_orders,
          COUNT(DISTINCT CASE WHEN customer_key IS NULL THEN order_no END)::int AS walkin_orders,
          COALESCE(SUM(CASE WHEN customer_key IS NOT NULL THEN amount + rounded_amount ELSE 0 END), 0)::numeric AS identified_revenue,
          COALESCE(SUM(CASE WHEN customer_key IS NULL THEN amount + rounded_amount ELSE 0 END), 0)::numeric AS walkin_revenue
        FROM fact_sales
        WHERE order_date >= $1::date
          AND order_date < ($2::date + INTERVAL '1 day')
          AND transaction_type <> 'REFUND'
        `,
        [start, end]
      ),
    ]);

    const allCustomers = rfmRes.rows.map((r) => ({
      customer_key: Number(r.customer_key),
      customer_name: r.customer_name,
      customer_type: r.customer_type,
      recency_days: Number(r.recency_days),
      frequency: Number(r.frequency),
      monetary: Number(r.monetary),
      last_order_date: r.last_order_date,
      r_score: Number(r.r_score),
      f_score: Number(r.f_score),
      m_score: Number(r.m_score),
      rfm_code: `${r.r_score}${r.f_score}${r.m_score}`,
      segment: r.segment as string,
    }));

    const totalCustomers = allCustomers.length;
    const totalRevenue = allCustomers.reduce((sum, c) => sum + c.monetary, 0);
    const avgRecency =
      totalCustomers > 0
        ? allCustomers.reduce((sum, c) => sum + c.recency_days, 0) / totalCustomers
        : 0;
    const avgFrequency =
      totalCustomers > 0
        ? allCustomers.reduce((sum, c) => sum + c.frequency, 0) / totalCustomers
        : 0;
    const avgMonetary = totalCustomers > 0 ? totalRevenue / totalCustomers : 0;

    // Aggregate per segment
    const segmentMap = new Map<
      string,
      { count: number; recency: number; frequency: number; monetary: number }
    >();
    for (const seg of SEGMENT_ORDER) {
      segmentMap.set(seg, { count: 0, recency: 0, frequency: 0, monetary: 0 });
    }
    for (const c of allCustomers) {
      const cur = segmentMap.get(c.segment) || {
        count: 0,
        recency: 0,
        frequency: 0,
        monetary: 0,
      };
      cur.count += 1;
      cur.recency += c.recency_days;
      cur.frequency += c.frequency;
      cur.monetary += c.monetary;
      segmentMap.set(c.segment, cur);
    }

    const segments = SEGMENT_ORDER.map((seg) => {
      const s = segmentMap.get(seg)!;
      const meta = SEGMENT_STRATEGY[seg];
      return {
        segment: seg,
        customer_count: s.count,
        customer_share: totalCustomers > 0 ? (s.count / totalCustomers) * 100 : 0,
        avg_recency: s.count > 0 ? s.recency / s.count : 0,
        avg_frequency: s.count > 0 ? s.frequency / s.count : 0,
        avg_monetary: s.count > 0 ? s.monetary / s.count : 0,
        total_revenue: s.monetary,
        revenue_share: totalRevenue > 0 ? (s.monetary / totalRevenue) * 100 : 0,
        description: meta.desc,
        action: meta.action,
      };
    }).filter((s) => s.customer_count > 0);

    // Dynamic insights
    const topRevSeg = [...segments].sort((a, b) => b.total_revenue - a.total_revenue)[0];
    const atRiskSeg = segments.find((s) => s.segment === "At Risk");
    const championsSeg = segments.find((s) => s.segment === "Champions");
    const topCustomer = allCustomers[0];

    const insights: string[] = [];
    if (topRevSeg) {
      insights.push(
        `Segmen ${topRevSeg.segment} menjadi penyumbang belanja terbesar sebesar ${topRevSeg.revenue_share.toFixed(
          1
        )}% (${topRevSeg.customer_count} pelanggan) dari total belanja pelanggan teridentifikasi.`
      );
    }
    if (championsSeg) {
      insights.push(
        `Terdapat ${championsSeg.customer_count} pelanggan Champions dengan rata-rata ${championsSeg.avg_frequency.toFixed(
          0
        )} transaksi dan kunjungan terakhir rata-rata ${championsSeg.avg_recency.toFixed(
          0
        )} hari lalu.`
      );
    }
    if (atRiskSeg) {
      insights.push(
        `Perhatian khusus: ${atRiskSeg.customer_count} pelanggan bernilai tinggi berada di segmen At Risk (rata-rata tidak berkunjung ${atRiskSeg.avg_recency.toFixed(
          0
        )} hari) dengan kontribusi historis ${atRiskSeg.revenue_share.toFixed(1)}% dari total belanja pelanggan teridentifikasi.`
      );
    }
    if (topCustomer) {
      insights.push(
        `Pelanggan teratas adalah ${topCustomer.customer_name} dengan ${topCustomer.frequency} transaksi dan total belanja Rp ${Math.round(
          topCustomer.monetary
        ).toLocaleString("id-ID")}.`
      );
    }

    const customers = segmentFilter
      ? allCustomers.filter((c) => c.segment === segmentFilter)
      : allCustomers;

    const cov = coverageRes.rows[0] || {};

    return NextResponse.json({
      success: true,
      range: { start, end },
      kpi: {
        total_customers: totalCustomers,
        total_revenue: totalRevenue,
        avg_recency: avgRecency,
        avg_frequency: avgFrequency,
        avg_monetary: avgMonetary,
        at_risk_count: atRiskSeg?.customer_count || 0,
      },
      coverage: {
        identified_orders: Number(cov.identified_orders || 0),
        walkin_orders: Number(cov.walkin_orders || 0),
        identified_revenue: Number(cov.identified_revenue || 0),
        walkin_revenue: Number(cov.walkin_revenue || 0),
      },
      segments,
      insights,
      customers,
    });
  } catch (error: any) {
    console.error("RFM API Error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Database error" },
      { status: 500 }
    );
  } finally {
    if (client) client.release();
  }
}
