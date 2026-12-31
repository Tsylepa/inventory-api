# 03: Record issues

Status: done

**Spec:** [Inventory](../archive/spec.md)

**Blocked by:** 02

## What to build

A user records an issue when a product leaves the stock for any reason, such as sale, damage or correcting a mistaken receipt. An issue that exceeds the stock is refused, so stock is never negative.

## Acceptance criteria

- [x] `POST /products/:id/issues` takes `{ quantity, note? }` and responds 201 with `{ movement, stock }`, where the movement's `type` is `issue`, its `quantity` is positive and `stock` is the stock after the issue.
- [x] `quantity` and `note` follow the same rules as for a receipt.
- [x] An issue that exceeds the stock responds 409 with `{ error, stock }`, where `stock` is the current stock. Nothing is recorded.
- [x] Issuing exactly all of the stock succeeds and leaves `0`.
- [x] The stock check and the recording happen in one immediate transaction.
- [x] When simultaneous issues together exceed the stock, only those that fit are recorded.
- [x] `GET /products` shows the stock with issues subtracted.
- [x] An unknown product responds 404.
- [x] The endpoint works for both roles and responds 401 without a session.
- [x] The README describes the endpoint and how to correct a mistaken movement with an opposite one.
- [x] Automated tests cover this behaviour.

## How to verify

1. Create a product and record a receipt of 10.
2. `POST /products/<id>/issues` with `{"quantity":4,"note":"Sold"}`: 201, the stock is `6`.
3. Issue 7: 409 with the stock `6`. `GET /products` still shows `6`.
4. Issue 6: 201, the stock is `0`.
5. Issue 1: 409 with the stock `0`.
