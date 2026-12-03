"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { prisma } from "@/lib/db";
import { notifyOrderEvent } from "@/lib/notify";
import { CARRIERS } from "@/lib/order-labels";

export type ActionState = { error?: string; ok?: string };

/** 発送済みにして、お客様に発送メールを送る */
export async function markShipped(orderId: string, _prev: ActionState, form: FormData): Promise<ActionState> {
  const carrier = String(form.get("carrier") ?? "");
  const trackingNumber = String(form.get("trackingNumber") ?? "").replace(/[^0-9A-Za-z]/g, "");
  if (!(carrier in CARRIERS)) return { error: "配送業者を選択してください" };
  if (!trackingNumber) return { error: "お問い合わせ番号を入力してください" };

  // 前払いは支払済み、後払い（NP）は入金前でも発送できる
  const { count } = await prisma.order.updateMany({
    where: {
      id: orderId,
      OR: [{ status: "paid" }, { status: "awaiting_payment", paymentProvider: "np_atobarai" }],
    },
    data: { status: "shipped", carrier, trackingNumber, shippedAt: new Date() },
  });
  if (count === 0) return { error: "この注文は発送済みにできません（支払い状態を確認してください）" };

  after(() => notifyOrderEvent(orderId, "order_shipped").catch((err) => console.error("notify failed", err)));
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: "発送済みにしました。お客様に発送メールを送信します" };
}

/** キャンセル扱いにする（返金は Stripe / Paidy の管理画面で行う） */
export async function cancelOrder(orderId: string, _prev: ActionState, _form: FormData): Promise<ActionState> {
  const { count } = await prisma.order.updateMany({
    where: { id: orderId, status: { notIn: ["shipped", "canceled"] } },
    data: { status: "canceled" },
  });
  if (count === 0) return { error: "この注文はキャンセルできません" };
  revalidatePath(`/admin/orders/${orderId}`);
  return { ok: "キャンセルにしました。支払い済みの場合は決済サービス側で返金してください" };
}
