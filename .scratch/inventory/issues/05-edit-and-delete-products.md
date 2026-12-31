# 05: Edit and delete products

Status: ready-for-agent

**Spec:** [Inventory](../spec.md)

**Blocked by:** 02

## What to build

A user corrects a product's name, SKU or unit, and deletes a product created by mistake. Once a product has movements, its unit cannot change and it cannot be deleted, so the history keeps its meaning.

## Acceptance criteria

- [ ] `PATCH /products/:id` takes any non-empty subset of `name`, `sku` and `unit` and responds 200 with the product, including its current stock. Omitted fields do not change.
- [ ] The fields follow the same rules as when creating a product. Invalid data or a body without any of these fields responds 400.
- [ ] An SKU taken by another product responds 409. Sending the product's own SKU, in any letter case, is allowed.
- [ ] The name and the SKU can change when the product has movements.
- [ ] Changing the unit of a product with movements responds 409, and none of the fields in the request change. Sending its current unit is allowed.
- [ ] `DELETE /products/:id` responds 204 for a product without movements, which then disappears from `GET /products`. Its SKU can be used again.
- [ ] Deleting a product with movements responds 409 and changes nothing.
- [ ] The check for movements happens in one immediate transaction with the change or deletion.
- [ ] An unknown product responds 404 to both requests.
- [ ] Both endpoints work for both roles and respond 401 without a session.
- [ ] The README describes both endpoints.
- [ ] Automated tests cover this behaviour.

## How to verify

1. Create a product measured in `pcs`. `PATCH /products/<id>` with `{"unit":"kg"}`: 200, the unit is `kg`.
2. Record a receipt of 2.5.
3. `PATCH` with `{"name":"New name","unit":"pcs"}`: 409, and `GET /products` shows the old name.
4. `PATCH` with `{"name":"New name"}`: 200, the stock is `2.5`.
5. `DELETE /products/<id>`: 409.
6. Create another product and delete it: 204, and it is no longer listed.
