import { prisma } from "@/lib/db";
import { ORDER_STATUS_LABELS, formatDateTime, itemLabel, paymentLabel, timeSlotLabel } from "@/lib/order-labels";

export const dynamic = "force-dynamic";

const escape = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`;

/** 注文一覧の CSV（Excel で文字化けしないよう BOM 付き UTF-8） */
export async function GET(req: Request) {
  const status = new URL(req.url).searchParams.get("status") || undefined;
  const orders = await prisma.order.findMany({
    where: { status: status ?? { notIn: ["pending", "failed"] } },
    orderBy: { createdAt: "asc" },
    include: { items: true },
  });

  const header = [
    "注文番号", "注文日時", "状態", "支払い方法", "合計", "送料", "商品",
    "氏名", "フリガナ", "郵便番号", "住所", "電話", "メール", "お届け希望日", "時間帯", "備考", "配送業者", "お問い合わせ番号",
  ];
  const rows = orders.map((o) => [
    o.orderNumber, formatDateTime(o.createdAt), ORDER_STATUS_LABELS[o.status] ?? o.status, paymentLabel(o), o.total, o.shippingFee,
    o.items.map((i) => `${itemLabel(i)}×${i.quantity}`).join(" / "),
    o.customerName, o.customerKana, o.postalCode, `${o.prefecture}${o.city}${o.address1} ${o.address2 ?? ""}`.trim(),
    o.phone, o.email, o.deliveryDate ?? "", timeSlotLabel(o.deliveryTimeSlot), o.note ?? "", o.carrier ?? "", o.trackingNumber ?? "",
  ]);
  const csv = "﻿" + [header, ...rows].map((r) => r.map(escape).join(",")).join("\r\n");

  const date = new Date().toISOString().slice(0, 10);
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="orders-${date}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
