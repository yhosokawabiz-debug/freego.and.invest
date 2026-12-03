import { ORDER_STATUS_LABELS } from "@/lib/order-labels";

const STATUS_COLORS: Record<string, string> = {
  paid: "#b3261e",
  awaiting_payment: "#8a6d00",
  shipped: "#2e7d32",
};

export function StatusBadge({ status }: { status: string }) {
  return (
    <span style={{ color: STATUS_COLORS[status] ?? "var(--muted)", fontWeight: 600 }}>
      {ORDER_STATUS_LABELS[status] ?? status}
    </span>
  );
}
