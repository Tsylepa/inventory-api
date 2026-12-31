# 01: Create and list products

Status: ready-for-agent

**Spec:** [Inventory](../spec.md)

**Blocked by:** None (can start immediately)

## What to build

Any logged-in user can create a product with a name, an SKU and a unit, and see all products in one list. No movements exist yet, so every product has zero stock.

First, move the login and employee registration steps that the existing tests repeat into a shared test helper, so that the inventory tests can use it too.

## Acceptance criteria

- [ ] The repeated test setup is shared, and the existing tests still pass with their assertions unchanged.
- [ ] `POST /products` responds 201 with `{ id, name, sku, unit, stock }`, where `stock` is `0`.
- [ ] `name` is required, trimmed and has 1-200 characters. Two products may have the same name.
- [ ] `sku` is required, has 1-64 characters (Latin letters, digits, `.`, `_`, `-`, `/`) and is stored and returned in upper case.
- [ ] `unit` is required and is one of `pcs`, `kg`, `l`, `m`.
- [ ] Invalid data responds 400 with an error that names the field.
- [ ] An SKU that is already taken responds 409, also when it differs only by letter case.
- [ ] `GET /products` responds 200 with all products, ordered by name in Ukrainian collation and then by SKU.
- [ ] Both endpoints work for an employee and for the administrator, and respond 401 without a session.
- [ ] The README describes both endpoints and no longer says that inventory endpoints are still to come.
- [ ] Automated tests cover this behaviour.

## How to verify

1. Log in as an employee and save the cookie.
2. `POST /products` with `{"name":"Яблука","sku":"ap-1","unit":"kg"}`: 201, the SKU is `AP-1` and the stock is `0`.
3. Send the same request with the SKU `AP-1`: 409.
4. `POST /products` with the unit `box`: 400.
5. Create a product named `Їжа`, then `GET /products`: `Їжа` comes before `Яблука`.
6. `GET /products` without the cookie: 401.
