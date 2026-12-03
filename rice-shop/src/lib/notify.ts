// 注文イベントの通知（店舗向け: メール / Slack / LINE、お客様向け: メール）。
// 各チャネルは環境変数が設定されているものだけ送る。Notification テーブルの一意制約で
// 同じ注文・同じ種類の通知は 1 回しか送らない（Webhook の再送や画面の二重送信対策）。

import { Prisma, type Order, type OrderItem } from "@prisma/client";
import { yen } from "./catalog";
import { prisma } from "./db";
import { CARRIERS, formatDateTime, itemLabel, paymentLabel, timeSlotLabel, type Carrier } from "./order-labels";

export type NotificationKind = "order_received" | "order_paid" | "order_shipped";
type OrderWithItems = Order & { items: OrderItem[] };

const SHOP_NAME = process.env.SHOP_NAME ?? "FREEGO お米のオンラインショップ";
const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export async function notifyOrderEvent(orderId: string, kind: NotificationKind): Promise<void> {
  try {
    await prisma.notification.create({ data: { orderId, kind } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") return; // 送信済み
    throw err;
  }

  const order = await prisma.order.findUnique({ where: { id: orderId }, include: { items: true } });
  if (!order) return;

  const shopText = shopMessage(order, kind);
  const results = await Promise.allSettled([
    sendEmail(process.env.SHOP_NOTIFY_EMAIL, `【${SHOP_TITLES[kind]}】${order.orderNumber} ${yen(order.total)}`, shopText),
    sendSlack(shopText),
    sendLine(shopText),
    sendEmail(order.email, `【${SHOP_NAME}】${CUSTOMER_TITLES[kind]}（${order.orderNumber}）`, customerMessage(order, kind)),
  ]);
  results.forEach((r, i) => {
    // 個人情報はログに出さない
    if (r.status === "rejected") console.error(`notify ${kind} channel#${i} failed`, order.orderNumber, String(r.reason));
  });
}

const SHOP_TITLES: Record<NotificationKind, string> = {
  order_received: "新規注文・入金待ち",
  order_paid: "入金確認・要発送",
  order_shipped: "発送済み",
};

const CUSTOMER_TITLES: Record<NotificationKind, string> = {
  order_received: "ご注文を受け付けました",
  order_paid: "ご注文・お支払いを確認しました",
  order_shipped: "商品を発送しました",
};

function itemsBlock(order: OrderWithItems): string {
  return order.items.map((i) => `・${itemLabel(i)} × ${i.quantity}  ${yen(i.unitPrice * i.quantity)}`).join("\n");
}

function deliveryLine(order: Order): string {
  return `お届け希望: ${order.deliveryDate ?? "最短"} / ${timeSlotLabel(order.deliveryTimeSlot)}`;
}

function shopMessage(order: OrderWithItems, kind: NotificationKind): string {
  return [
    `[${SHOP_TITLES[kind]}] ${order.orderNumber}`,
    `${formatDateTime(order.createdAt)} / ${paymentLabel(order)} / 合計 ${yen(order.total)}`,
    itemsBlock(order),
    `${order.customerName} 様（${order.prefecture}）`,
    deliveryLine(order),
    order.note ? `備考: ${order.note}` : "",
    `${siteUrl()}/admin/orders/${order.id}`,
  ]
    .filter(Boolean)
    .join("\n");
}

const PAYMENT_GUIDE: Record<string, string> = {
  konbini: "コンビニでのお支払い番号は、決済画面に表示された内容（Stripe からのメール）をご確認ください。お支払い確認後に精米・発送いたします。",
  customer_balance: "お振込先の口座は、決済画面に表示された内容（Stripe からのメール）をご確認ください。ご入金確認後に精米・発送いたします。",
  np_atobarai: "請求書は商品とは別に郵送されます。発行日から14日以内にお支払いください。",
};

function customerMessage(order: OrderWithItems, kind: NotificationKind): string {
  const header = `${order.customerName} 様\n\n${SHOP_NAME}をご利用いただきありがとうございます。`;
  const summary = [
    `ご注文番号: ${order.orderNumber}`,
    itemsBlock(order),
    `送料: ${order.shippingFee === 0 ? "無料" : yen(order.shippingFee)}`,
    `合計（税込）: ${yen(order.total)}`,
    `お支払い方法: ${paymentLabel(order)}`,
    deliveryLine(order),
    `お届け先: 〒${order.postalCode} ${order.prefecture}${order.city}${order.address1} ${order.address2 ?? ""}`,
  ].join("\n");

  let body: string;
  if (kind === "order_received") {
    body = `ご注文を受け付けました。\n${PAYMENT_GUIDE[order.paymentMethod ?? ""] ?? "お支払いの確認後に精米・発送いたします。"}`;
  } else if (kind === "order_paid") {
    body = "お支払いを確認しました。ご注文を受けてから精米し、発送いたします。発送時にあらためてご連絡します。";
  } else {
    const carrier = CARRIERS[order.carrier as Carrier];
    body = [
      "ご注文の商品を発送しました。",
      carrier ? `配送業者: ${carrier.label}` : "",
      order.trackingNumber ? `お問い合わせ番号: ${order.trackingNumber}` : "",
      carrier ? `配送状況: ${carrier.trackingUrl}` : "",
    ]
      .filter(Boolean)
      .join("\n");
  }

  return `${header}\n\n${body}\n\n――― ご注文内容 ―――\n${summary}\n\n${SHOP_NAME}\n${siteUrl()}`;
}

// --- 送信チャネル -------------------------------------------------------------

/** Resend（https://resend.com）でメール送信 */
async function sendEmail(to: string | undefined, subject: string, text: string): Promise<void> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from || !to) return;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text, reply_to: process.env.MAIL_REPLY_TO || undefined }),
  });
  if (!res.ok) throw new Error(`resend ${res.status}`);
}

/** Slack Incoming Webhook */
async function sendSlack(text: string): Promise<void> {
  const url = process.env.SLACK_WEBHOOK_URL;
  if (!url) return;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  if (!res.ok) throw new Error(`slack ${res.status}`);
}

/** LINE Messaging API のプッシュメッセージ（LINE Notify は 2025 年 3 月に終了） */
async function sendLine(text: string): Promise<void> {
  const token = process.env.LINE_CHANNEL_ACCESS_TOKEN;
  const to = process.env.LINE_TO;
  if (!token || !to) return;
  const res = await fetch("https://api.line.me/v2/bot/message/push", {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ to, messages: [{ type: "text", text: text.slice(0, 5000) }] }),
  });
  if (!res.ok) throw new Error(`line ${res.status}`);
}
