# 04: View a product's movement history

Status: done

**Spec:** [Inventory](../archive/spec.md)

**Blocked by:** 02

## What to build

A user sees all movements of one product, newest first, and who recorded each of them, so that they can find out how its stock came about.

This ticket does not depend on issues (03). If they are already implemented, the history includes them.

## Acceptance criteria

- [x] `GET /products/:id/movements` responds 200 with all movements of the product, from the most recently recorded.
- [x] Each movement has the same shape as in the response to recording it.
- [x] Movements recorded at the same millisecond are still in the reverse order of recording.
- [x] Movements of other products are not included.
- [x] Movements of a disabled user still show their `id` and `username`.
- [x] A product without movements responds with an empty list, and an unknown product responds 404.
- [x] The endpoint works for both roles and responds 401 without a session.
- [x] The README describes the endpoint.
- [x] Automated tests cover this behaviour.

## How to verify

1. Create a product. `GET /products/<id>/movements`: an empty list.
2. Record a receipt as an employee and then another as the administrator.
3. `GET /products/<id>/movements`: the administrator's movement comes first, and each has its author, time and note.
4. Disable the employee and repeat the request as the administrator: the employee's username is still there.
5. `GET /products/999/movements`: 404.
