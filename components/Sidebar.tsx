"use client";

import {
  LayoutDashboard,
  Package,
  Settings,
  ShoppingBag,
  WalletCards,
} from "lucide-react";

export type NavKey =
  | "beranda"
  | "penjualan"
  | "produk"
  | "keuangan"
  | "pengaturan";

const NAV_ITEMS: {
  key: NavKey;
  label: string;
  href: string;
  icon: typeof LayoutDashboard;
}[] = [
  { key: "beranda", label: "Beranda", href: "/", icon: LayoutDashboard },
  { key: "penjualan", label: "Penjualan", href: "/penjualan", icon: ShoppingBag },
  { key: "produk", label: "Produk", href: "/produk", icon: Package },
  { key: "keuangan", label: "Keuangan", href: "/keuangan", icon: WalletCards },
  { key: "pengaturan", label: "Pengaturan", href: "/pengaturan", icon: Settings },
];

export function Sidebar({ active }: { active: NavKey }) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">K</div>
        <div>
          <strong>Kusuma</strong>
          <span>Analytics</span>
        </div>
      </div>

      <nav>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = item.key === active;
          return (
            <a
              key={item.key}
              href={isActive ? undefined : item.href}
              className={isActive ? "active" : undefined}
            >
              <Icon />
              {item.label}
            </a>
          );
        })}
      </nav>

      <div className="sidebar-note">
        <b>Dashboard Analitik</b>
        <p>Data bersumber dari data warehouse Warkop Kusuma.</p>
      </div>
    </aside>
  );
}
