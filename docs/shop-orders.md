# Shop orders

The home page, the shop and the product page sell with one checkout, `pp-order.js`. It loads after `/config.js` and before the page's own script, which keeps the basket (`pp_cart` in the browser).

1. **Details.** Name, phone, email, address, state, notes.
2. **Review.** `POST /api/orders/prices` says what each item costs today. A changed price is corrected and pointed out. An item that is no longer sold, or whose size or colour is missing, is taken out and named.
3. **Payment.** With a Paystack key: card, bank or transfer, in Paystack's own window. Without one, or when Paystack does not load: *Send order on WhatsApp*, with the message written out.
4. **Done.** The order goes to `POST /api/orders`.

The browser never writes to the `orders` table. The Worker looks up every item in `shop_products` and saves the shop's own name, size and price. If a customer paid a different sum, both are kept and the admin says so.

A paid order is kept in the browser (`pp_unsent_orders`) until the server has it: three tries, again when the connection comes back, and again on the next visit, up to 14 days. The same reference is saved once. If the three tries fail, the customer is asked to send the order on WhatsApp. The items and the address are also written beside the payment in Paystack.

## Setup

1. Run `supabase/shop_orders.sql` in Supabase → SQL Editor, and `supabase/admin_dashboard.sql` again for the sales figures. Both are safe to re-run.
2. Cloudflare → Workers & Pages → puppyplace-ng → Settings → Variables and Secrets. Add both as type **Secret**:

| Name | Starts with | What for |
|---|---|---|
| `PAYSTACK_PUBLIC_KEY` | `pk_live_` | Turns card payment on. Without it the checkout finishes on WhatsApp. |
| `PAYSTACK_SECRET_KEY` | `sk_live_` | The Worker asks Paystack whether each payment really came in. Without it the admin says *Check payment*. |

Both are in Paystack → Settings → API Keys & Webhooks. The secret key belongs nowhere else: not in a page, a chat or this repository. To try it without real money, use the two test keys (`pk_test_`, `sk_test_`): the checkout then shows Paystack's test card, and the admin marks the order *Test payment*.

`N8N_WEBHOOK_URL` is optional: every paid order is also sent there.

## Status

| In the admin | `status` | |
|---|---|---|
| Not paid yet | `unpaid` | Sent on WhatsApp (`transaction_id` is `whatsapp`), or Paystack says the payment failed. Not counted as a sale. Agree the payment, then mark it Processing. |
| Processing | `processing` | Paid, to be sent out. |
| Shipped, Delivered, Cancelled | same | Set in the admin. |

`transaction_id` is Paystack's number and is only filled in when Paystack confirmed the payment (`test-…` for a test payment). `items` is text: `[{ id, n: name, e: emoji, v: size or colour, p: price, qty }]`, with `unlisted: true` for something the shop does not sell as asked.

## Limits

60 orders an hour, then only payments confirmed by Paystack are taken. The store gets a WhatsApp message for the first 10 orders of an hour.
