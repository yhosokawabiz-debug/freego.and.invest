import Link from "next/link";

export const dynamic = "force-dynamic";
export const metadata = { title: "管理画面", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div>
      <nav style={{ display: "flex", gap: 16, marginBottom: 16 }}>
        <strong>管理画面</strong>
        <Link href="/admin">注文一覧</Link>
      </nav>
      {children}
    </div>
  );
}
