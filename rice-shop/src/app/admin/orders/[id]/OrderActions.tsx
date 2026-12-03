"use client";

import { useActionState } from "react";
import { CARRIERS } from "@/lib/order-labels";
import { cancelOrder, markShipped, type ActionState } from "./actions";

export function OrderActions({ orderId, canShip, canCancel }: { orderId: string; canShip: boolean; canCancel: boolean }) {
  const [shipState, shipAction, shipping] = useActionState<ActionState, FormData>(markShipped.bind(null, orderId), {});
  const [cancelState, cancelAction, canceling] = useActionState<ActionState, FormData>(cancelOrder.bind(null, orderId), {});

  // 成功すると状態が変わってフォームが消えるので、完了メッセージはフォームの外に出す
  const done = shipState.ok ?? cancelState.ok;

  return (
    <>
      {done && <p className="notice" style={{ color: "var(--ok)" }}>{done}</p>}
      {canShip && (
        <form action={shipAction} className="card" style={{ marginBottom: 16 }}>
          <h3>発送登録</h3>
          <div className="field">
            <label htmlFor="carrier">配送業者</label>
            <select id="carrier" name="carrier" defaultValue="yamato">
              {Object.entries(CARRIERS).map(([k, c]) => <option key={k} value={k}>{c.label}</option>)}
            </select>
          </div>
          <div className="field">
            <label htmlFor="tracking">お問い合わせ番号</label>
            <input id="tracking" name="trackingNumber" inputMode="numeric" required />
          </div>
          <button className="btn btn-block" disabled={shipping}>{shipping ? "処理中…" : "発送済みにしてメール送信"}</button>
          {shipState.error && <p className="error">{shipState.error}</p>}
        </form>
      )}
      {canCancel && (
        <form
          action={cancelAction}
          onSubmit={(e) => { if (!confirm("この注文をキャンセルにしますか？")) e.preventDefault(); }}
        >
          <button className="btn btn-secondary btn-block" disabled={canceling}>注文をキャンセル扱いにする</button>
          {cancelState.error && <p className="error">{cancelState.error}</p>}
        </form>
      )}
    </>
  );
}
