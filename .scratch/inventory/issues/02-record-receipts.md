# 02: Record receipts

Status: ready-for-agent

**Spec:** [Inventory](../spec.md)

**Blocked by:** 01

## What to build

A user records a receipt of a product, with an optional note, and sees the new stock at once. The product list shows the actual stock, calculated from the movements as described in ADR-0003.

## Acceptance criteria

- [ ] `POST /products/:id/receipts` takes `{ quantity, note? }` and responds 201 with `{ movement, stock }`, where `stock` is the stock after the receipt.
- [ ] The movement is `{ id, type, quantity, note, recordedAt, recordedBy }`: `type` is `receipt`, `recordedAt` is an ISO 8601 UTC time and `recordedBy` is `{ id, username }`.
- [ ] The author is the logged-in user and the time is the server's. Values for them in the request have no effect.
- [ ] `quantity` is a number greater than 0 and at most 1,000,000, with at most three decimal places. Anything else responds 400 and is not rounded.
- [ ] For a product measured in `pcs`, a fractional quantity responds 400.
- [ ] `note` is trimmed and has at most 500 characters; a longer one or one that is not text responds 400. A missing or empty note is returned as `null`.
- [ ] `GET /products` shows the stock of every product, and `0` for those without movements.
- [ ] Fractions add up exactly: receipts of 0.1 and 0.2 give a stock of 0.3.
- [ ] An unknown product responds 404.
- [ ] The endpoint works for both roles and responds 401 without a session.
- [ ] The README describes the endpoint.
- [ ] Automated tests cover this behaviour.

## How to verify

1. Create a product measured in `kg`, and one measured in `pcs`.
2. `POST /products/<kg id>/receipts` with `{"quantity":0.1,"note":"First delivery"}`: 201, the stock is `0.1` and the author is you.
3. Repeat with the quantity `0.2`: the stock is `0.3`.
4. Send the quantities `0`, `-1`, `1.2345` and `1000001`: 400 each time.
5. Send `1.5` to the product in `pcs`: 400.
6. `GET /products`: the stock is `0.3` for the first product and `0` for the second.
