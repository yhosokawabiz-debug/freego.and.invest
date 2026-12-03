# 本番公開の手順

実際の注文を受けるまでの手順。**上から順に**進める。
「人」は人間がブラウザで行う作業、「Claude Code」は Claude Code に頼める作業。

---

## 0. 公開前に必ず埋めるもの（人）

ここが空のまま公開すると、法令違反や「売れない・届かない」の原因になる。

- [ ] 商品データ（品種・価格・説明・写真）— 今はサンプル 4 品種のまま（`src/lib/catalog.ts`）
- [ ] 特定商取引法に基づく表記の【要記入】（`src/app/legal/tokushoho/page.tsx`）
- [ ] プライバシーポリシー — **ページ自体がまだ無い**（個人情報を扱うので必須）
- [ ] 送料・定期便の割引率・配送業者の確定（`docs/requirements.md` の【要確認】）

> Claude Code への指示例：
> 「docs/go-live.md の 0 番を進めたい。添付の商品情報で catalog.ts を差し替えて、特商法の【要記入】を以下の内容で埋めて、プライバシーポリシーのページを作って」

---

## 1. アカウントを作る（人）

| サービス | 用途 | 費用の目安 | 注意 |
|---|---|---|---|
| ドメイン（お名前.com など） | `shop.example.jp` など | 年 1,000〜3,000 円 | メール送信元にも使う |
| [Vercel](https://vercel.com) | サイトの公開 | 商用利用は Pro（月 $20） | Hobby プランは商用不可 |
| [Neon](https://neon.tech) | データベース（PostgreSQL） | 無料〜 | リージョンは **AWS Asia Pacific (Tokyo)** |
| [Stripe](https://stripe.com/jp) | カード・コンビニ・銀行振込・PayPay | 決済手数料のみ | **本番利用の申請（本人確認・審査）が必要**。サイト URL と特商法ページを求められる |
| [Paidy](https://paidy.com/merchant/) | あと払い | 決済手数料のみ | 加盟店審査あり（数週間かかることがある） |
| [Resend](https://resend.com) | メール送信 | 月 3,000 通まで無料 | 送信元ドメインの DNS 認証が必要 |
| Slack | 店舗への通知 | 無料 | Incoming Webhook を作成 |
| LINE 公式アカウント | 店舗への通知 | 無料プランあり | Messaging API を有効化 |

審査に時間がかかる **Stripe 本番申請と Paidy 加盟店申請は最初に出しておく**。

---

## 2. 通知の設定値を集める（人）

### メール（Resend）
1. Resend にドメインを追加し、表示される DNS レコード（SPF・DKIM）をドメイン管理画面に登録
2. API Keys で鍵を作成 → `RESEND_API_KEY`
3. 送信元 `MAIL_FROM`（例: `FREEGO お米のオンラインショップ <shop@example.jp>`）
4. 注文通知を受け取るアドレス → `SHOP_NOTIFY_EMAIL`

### Slack
1. https://api.slack.com/apps → Create New App → Incoming Webhooks を ON
2. 通知したいチャンネルを選んで Webhook URL を発行 → `SLACK_WEBHOOK_URL`

### LINE
1. [LINE Developers](https://developers.line.biz/) で公式アカウントの Messaging API チャネルを作成
2. 「Messaging API 設定」でチャネルアクセストークン（長期）を発行 → `LINE_CHANNEL_ACCESS_TOKEN`
3. 「チャネル基本設定」の「あなたのユーザー ID」（`U` で始まる）→ `LINE_TO`
4. 自分のスマホでその公式アカウントを友だち追加（しないと届かない）

使わないチャネルは空欄のままでよい（設定されたものだけ送られる）。

---

## 3. Vercel に公開する（人）

1. Neon でプロジェクトを作成し、接続文字列（`postgresql://...`）をコピー
   - マイグレーションも同じ URL で流すので、**Pooled ではない方（Direct connection）** を使う
2. Vercel → Add New → Project → GitHub の `freego.and.invest` を選択
3. **Root Directory を `rice-shop` に設定**（重要）
4. Environment Variables に `.env.example` の項目をすべて入力
   - `NEXT_PUBLIC_SITE_URL` は本番 URL（例: `https://shop.example.jp`）
   - `ADMIN_PASSWORD` は 20 文字以上のランダムな文字列
   - Stripe・Paidy は **最初はテスト用のキー** を入れる
5. Deploy。ビルド時に `prisma migrate deploy` が走り、テーブルが作られる
6. Settings → Domains で独自ドメインを設定

---

## 4. Stripe の Webhook と支払い方法（人）

1. Stripe Dashboard → 開発者 → Webhook → エンドポイントを追加
   - URL: `https://（本番ドメイン）/api/webhooks/stripe`
   - イベント:
     `payment_intent.succeeded` `payment_intent.processing` `payment_intent.requires_action`
     `payment_intent.canceled` `invoice.paid` `customer.subscription.deleted`
2. 表示される署名シークレット（`whsec_...`）を Vercel の `STRIPE_WEBHOOK_SECRET` に設定 → Redeploy
3. 設定 → 支払い方法で、カード / Apple Pay / Google Pay / コンビニ / 銀行振込 / PayPay を有効化
4. 設定 → 支払い方法のドメインに本番ドメインを登録（Apple Pay に必要）
5. 設定 → カスタマーへのメールで「コンビニ・銀行振込の支払い案内」を送る設定にする

※ テストモードと本番モードで Webhook・キーは**別々**。本番に切り替えるときは 4 をもう一度行う。

---

## 5. テストモードで通しで確認（人 + Claude Code）

本番ドメインで、テストキーのまま以下を 1 件ずつ行い、**通知が届くこと**と**管理画面に出ること**を確認する。

- [ ] カード（`4242 4242 4242 4242`）→ 店舗にメール/Slack/LINE、お客様に「お支払いを確認しました」
- [ ] コンビニ払い → 「受付・入金待ち」通知 → Stripe ダッシュボードのテスト入金で「入金確認」通知
- [ ] 定期便 → 初回に「入金確認」通知、管理画面で 🔁 表示
- [ ] ペイディ（テスト用の電話番号・認証コードは Paidy のドキュメント参照）
- [ ] 管理画面 `/admin` で発送登録 → お客様に発送メール
- [ ] 管理画面の CSV ダウンロード

うまくいかないときは Vercel の Logs と Stripe の Webhook 配信履歴を見る。
Claude Code に「Vercel のログに出ているこのエラーを直して」とログを貼れば調べられる。

---

## 6. 本番キーに切り替えて公開（人）

1. Stripe 本番申請・Paidy 審査が通ったことを確認
2. Vercel の環境変数を本番キーに差し替え（`sk_live_` / `pk_live_`、Paidy 本番鍵、本番の `whsec_`）→ Redeploy
3. **自分で 1 件、本物のカードで購入** → 通知・管理画面を確認 → Stripe から返金
4. 公開・告知

---

## 日々の運用

1. 注文が入ると Slack / LINE / メールに「入金確認・要発送」が届く
2. `/admin` を開き「支払済み（要発送）」の注文を確認
3. 精米・梱包・出荷
4. 注文詳細で配送業者とお問い合わせ番号を入れて「発送済みにしてメール送信」
5. キャンセル・返金は、管理画面でキャンセル扱いにしたうえで Stripe / Paidy の管理画面から返金する
