import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { yen } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { StatusBadge } from "@/components/StatusBadge";
import { ORDER_STATUS_LABELS, formatDateTime, paymentLabel } from "@/lib/order-labels";

const PAGE_SIZE = 50;

export default async function AdminOrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string; q?: string; page?: string }>;
}) {
  const { status = "", q = "", page = "1" } = await searchParams;
  const pageNum = Math.max(1, Number(page) || 1);

  // 決済前（pending）・失敗は通常の業務では見ないので、既定では除外する
  const where: Prisma.OrderWhereInput = {
    status: status ? status : { notIn: ["pending", "failed"] },
    ...(q && {
      OR: [
        { orderNumber: { contains: q, mode: "insensitive" } },
        { customerName: { contains: q } },
        { customerKana: { contains: q } },
        { email: { contains: q, mode: "insensitive" } },
        { phone: { contains: q } },
      ],
    }),
  };

  const [orders, total, counts] = await Promise.all([
    prisma.order.findMany({
      where,
      orderBy: { createdAt: "desc" },
      take: PAGE_SIZE,
      skip: (pageNum - 1) * PAGE_SIZE,
      include: { items: true },
    }),
    prisma.order.count({ where }),
    prisma.order.groupBy({ by: ["status"], _count: true }),
  ]);
  const countOf = (s: string) => counts.find((c) => c.status === s)?._count ?? 0;
  const qs = (params: Record<string, string>) => `?${new URLSearchParams({ status, q, ...params })}`;

  return (
    <>
      <h1>注文一覧</h1>
      <div className="options" style={{ marginBottom: 12 }}>
        <Link className={`option${status === "" ? " selected" : ""}`} href={qs({ status: "", page: "1" })}>
          すべて
        </Link>
        {["paid", "awaiting_payment", "shipped", "canceled", "failed", "pending"].map((s) => (
          <Link key={s} className={`option${status === s ? " selected" : ""}`} href={qs({ status: s, page: "1" })}>
            {ORDER_STATUS_LABELS[s]}（{countOf(s)}）
          </Link>
        ))}
      </div>
      <form style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <input type="hidden" name="status" value={status} />
        <input name="q" defaultValue={q} placeholder="注文番号・氏名・フリガナ・メール・電話で検索" />
        <button className="btn" type="submit">検索</button>
        <a className="btn btn-secondary" href={`/api/admin/orders-csv${qs({})}`}>CSV</a>
      </form>

      <div style={{ overflowX: "auto" }}>
        <table className="card">
          <thead>
            <tr>
              <th>注文番号</th><th>注文日時</th><th>お客様</th><th>商品</th><th>合計</th><th>支払い</th><th>状態</th><th>お届け希望</th>
            </tr>
          </thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id}>
                <td><Link href={`/admin/orders/${o.id}`}>{o.orderNumber}</Link></td>
                <td>{formatDateTime(o.createdAt)}</td>
                <td>{o.customerName}<div className="muted">{o.prefecture}</div></td>
                <td>{o.items.map((i) => <div key={i.id}>{i.productName} {i.weightKg}kg×{i.quantity}{i.purchaseType !== "once" && " 🔁"}</div>)}</td>
                <td>{yen(o.total)}</td>
                <td>{paymentLabel(o)}</td>
                <td><StatusBadge status={o.status} /></td>
                <td>{o.deliveryDate ?? "最短"}</td>
              </tr>
            ))}
            {orders.length === 0 && <tr><td colSpan={8} className="muted">該当する注文はありません</td></tr>}
          </tbody>
        </table>
      </div>
      <p className="muted">
        {total} 件中 {Math.min(total, (pageNum - 1) * PAGE_SIZE + 1)}〜{Math.min(total, pageNum * PAGE_SIZE)} 件
        {pageNum > 1 && <> ・ <Link href={qs({ page: String(pageNum - 1) })}>前へ</Link></>}
        {pageNum * PAGE_SIZE < total && <> ・ <Link href={qs({ page: String(pageNum + 1) })}>次へ</Link></>}
      </p>
    </>
  );
}
