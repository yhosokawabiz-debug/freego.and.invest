import Link from "next/link";
import { notFound } from "next/navigation";
import { yen } from "@/lib/catalog";
import { prisma } from "@/lib/db";
import { CARRIERS, formatDateTime, itemLabel, paymentLabel, timeSlotLabel, type Carrier } from "@/lib/order-labels";
import { StatusBadge } from "@/components/StatusBadge";
import { OrderActions } from "./OrderActions";

const NOTIFICATION_LABELS: Record<string, string> = {
  order_received: "受付通知",
  order_paid: "入金確認通知",
  order_shipped: "発送通知",
};

function paymentDashboardUrl(provider: string, ref: string | null): string | null {
  if (!ref) return null;
  if (provider === "stripe" && ref.startsWith("pi_")) return `https://dashboard.stripe.com/payments/${ref}`;
  if (provider === "stripe" && ref.startsWith("in_")) return `https://dashboard.stripe.com/invoices/${ref}`;
  return null;
}

export default async function AdminOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const order = await prisma.order.findUnique({
    where: { id },
    include: { items: true, notifications: { orderBy: { createdAt: "asc" } } },
  });
  if (!order) notFound();

  const canShip = order.status === "paid" || (order.status === "awaiting_payment" && order.paymentProvider === "np_atobarai");
  const canCancel = !["shipped", "canceled"].includes(order.status);
  const dashboardUrl = paymentDashboardUrl(order.paymentProvider, order.paymentReference);
  const carrier = CARRIERS[order.carrier as Carrier];

  return (
    <>
      <p><Link href="/admin">← 注文一覧</Link></p>
      <h1 style={{ marginBottom: 0 }}>{order.orderNumber}</h1>
      <p><StatusBadge status={order.status} /> ・ {formatDateTime(order.createdAt)}</p>

      <div className="two-col">
        <div>
          <section className="card" style={{ marginBottom: 16 }}>
            <h3>商品</h3>
            {order.items.map((i) => (
              <div key={i.id} className="summary-line">
                <span>{itemLabel(i)} × {i.quantity}</span><span>{yen(i.unitPrice * i.quantity)}</span>
              </div>
            ))}
            <div className="summary-line"><span>送料</span><span>{yen(order.shippingFee)}</span></div>
            <div className="summary-line summary-total"><span>合計</span><span>{yen(order.total)}</span></div>
          </section>

          <section className="card" style={{ marginBottom: 16 }}>
            <h3>お届け先</h3>
            <p style={{ margin: 0 }}>
              {order.customerName}（{order.customerKana}）様<br />
              〒{order.postalCode} {order.prefecture}{order.city}{order.address1} {order.address2}<br />
              TEL {order.phone} ／ {order.email}
            </p>
            <p>お届け希望: {order.deliveryDate ?? "最短"} ／ {timeSlotLabel(order.deliveryTimeSlot)}</p>
            {order.note && <p className="notice">備考: {order.note}</p>}
          </section>

          <section className="card">
            <h3>支払い・発送</h3>
            <p style={{ margin: 0 }}>
              支払い方法: {paymentLabel(order)}<br />
              決済ID: {dashboardUrl ? <a href={dashboardUrl} target="_blank" rel="noreferrer">{order.paymentReference}</a> : order.paymentReference ?? "-"}
              {order.stripeSubscriptionId && <><br />定期便: <a href={`https://dashboard.stripe.com/subscriptions/${order.stripeSubscriptionId}`} target="_blank" rel="noreferrer">{order.stripeSubscriptionId}</a></>}
              {order.shippedAt && <><br />発送: {formatDateTime(order.shippedAt)} {carrier?.label} {order.trackingNumber}</>}
            </p>
            <p className="muted">
              通知履歴: {order.notifications.length ? order.notifications.map((n) => `${NOTIFICATION_LABELS[n.kind] ?? n.kind}（${formatDateTime(n.createdAt)}）`).join("、") : "なし"}
            </p>
          </section>
        </div>
        <div>
          <OrderActions orderId={order.id} canShip={canShip} canCancel={canCancel} />
        </div>
      </div>
    </>
  );
}
