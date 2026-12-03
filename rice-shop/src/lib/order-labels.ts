import { POLISH_LABELS, PURCHASE_TYPE_LABELS, type Polish, type PurchaseType } from "./catalog";
import { TIME_SLOT_LABELS } from "./checkout-schema";

export const ORDER_STATUS_LABELS: Record<string, string> = {
  pending: "決済前",
  awaiting_payment: "入金待ち",
  paid: "支払済み（要発送）",
  shipped: "発送済み",
  canceled: "キャンセル",
  failed: "決済失敗",
};

export const PAYMENT_METHOD_LABELS: Record<string, string> = {
  card: "クレジットカード",
  konbini: "コンビニ払い",
  customer_balance: "銀行振込",
  paypay: "PayPay",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  paidy: "ペイディ",
  np_atobarai: "NP後払い",
};

export const CARRIERS = {
  yamato: { label: "ヤマト運輸", trackingUrl: "https://toi.kuronekoyamato.co.jp/cgi-bin/tneko" },
  sagawa: { label: "佐川急便", trackingUrl: "https://k2k.sagawa-exp.co.jp/p/sagawa/web/okurijoinput.jsp" },
  japanpost: { label: "日本郵便", trackingUrl: "https://trackings.post.japanpost.jp/services/srv/search/input" },
} as const;
export type Carrier = keyof typeof CARRIERS;

export const itemLabel = (i: { productName: string; weightKg: number; polish: string; purchaseType: string }) =>
  `${i.productName} ${i.weightKg}kg・${POLISH_LABELS[i.polish as Polish] ?? i.polish}（${PURCHASE_TYPE_LABELS[i.purchaseType as PurchaseType] ?? i.purchaseType}）`;

export const timeSlotLabel = (slot: string | null) =>
  (slot && TIME_SLOT_LABELS[slot as keyof typeof TIME_SLOT_LABELS]) || "指定なし";

export const paymentLabel = (order: { paymentMethod: string | null; paymentProvider: string }) =>
  PAYMENT_METHOD_LABELS[order.paymentMethod ?? ""] ?? order.paymentMethod ?? order.paymentProvider;

export const formatDateTime = (d: Date) =>
  d.toLocaleString("ja-JP", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
