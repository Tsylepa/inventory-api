# Inventory: products, movements and stock

Status: ready-for-agent

## Problem Statement

Users can log in to the API, but it cannot yet do what it exists for. The shop has nowhere to record which products it keeps, what enters and leaves the stock, and how much is left. When a quantity looks wrong, nobody can tell which change caused it or who made it.

## Solution

Every user, employee or administrator, can maintain products and record movements: receipts, which add to a product's stock, and issues, which take from it for any reason. The API shows the current stock of all products and the full history of each product, including who recorded each movement. It refuses an issue that exceeds the stock, so stock is never negative. Movements are permanent; a mistake is corrected by an opposite movement.

## User Stories

### Products

1. As a user, I want to create a product with a name, an SKU and a unit, so that I can start tracking its stock.
2. As a user, I want to choose the SKU myself, so that it matches the codes the shop already uses.
3. As a user, I want the API to refuse an SKU that is already taken, so that one SKU always identifies one product.
4. As a user, I want `ab-1` and `AB-1` to be the same SKU, so that typing it differently does not create a duplicate.
5. As a user, I want SKUs limited to Latin letters, digits and a few symbols, so that two SKUs that look the same are the same.
6. As a user, I want two products to be allowed the same name, so that variants can differ only by SKU.
7. As a user, I want to pick the unit from a fixed list, so that the same unit is never spelled in several ways.
8. As a user, I want a new product to have zero stock, so that all stock comes from recorded movements.
9. As a user, I want to rename a product at any time, so that I can fix a typo or follow a supplier's renaming.
10. As a user, I want to change a product's SKU at any time, so that I can correct it without losing the history.
11. As a user, I want to change the unit of a product without movements, so that I can fix a mistake made when creating it.
12. As a user, I want the API to refuse a unit change once a product has movements, so that recorded quantities keep their meaning.
13. As a user, I want to delete a product without movements, so that one created by mistake does not stay in the list.
14. As a user, I want the API to refuse to delete a product with movements, so that history is never lost.
15. As a user, I want a clear error when product data is invalid, so that I know what to fix.

### Stock

16. As a user, I want to see all products with their current stock in one list, so that I know what the shop has now.
17. As a user, I want products with zero stock in the list, so that I notice what has run out.
18. As a user, I want the list ordered by name, so that I can find a product easily.
19. As a user, I want stock to match the sum of the movements exactly, including fractions, so that I can trust it.

### Movements

20. As a user, I want to record a receipt, so that goods that arrived are added to the stock.
21. As a user, I want to record an issue, so that goods that were sold, damaged or lost are taken from the stock.
22. As a user, I want to record fractional quantities of products measured in kilograms, litres or metres, so that the records match reality.
23. As a user, I want the API to refuse a fractional quantity of a product measured in pieces, so that an obvious mistake is not recorded.
24. As a user, I want the API to refuse a zero, negative or implausibly large quantity, so that typing errors do not distort the stock.
25. As a user, I want the API to refuse an issue that exceeds the stock, so that stock is never negative.
26. As a user, I want that refusal to tell me the current stock, so that I know how much I can issue.
27. As a user, I want a refused issue to change nothing, so that I can safely correct the quantity and try again.
28. As a user, I want to issue exactly all of the stock, so that a product can run out.
29. As a user, I want to add an optional note to a movement, so that others understand why it happened.
30. As a user, I want to see the new stock right after recording a movement, so that I can check the result at once.
31. As a user, I want to correct a mistaken movement with an opposite one, so that the stock is right again and the history stays complete.
32. As a user, I want two issues sent at the same time never to take more than there is, so that the stock stays correct when several people work at once.

### History and access

33. As a user, I want to see all movements of one product, newest first, so that I can find out how its stock came about.
34. As a user, I want to see who recorded each movement, so that I know whom to ask about it.
35. As a user, I want movements of a disabled user to keep showing their author, so that the history stays complete after someone leaves.
36. As a user, I want to see when each movement was recorded, so that I can match it with real events.
37. As an administrator, I want the author and time of a movement to be set by the server, so that nobody can record one in another person's name or backdate it.
38. As an administrator, I want to do everything in the inventory that an employee can, so that I can stand in for them.
39. As an administrator, I want the inventory closed to anyone who is not logged in, so that outsiders can neither see nor change it.

## Implementation Decisions

### General

- Terms follow `GLOSSARY.md`: Product, SKU, Unit, Movement, Receipt, Issue, Stock.
- Stock is derived from immutable movements, as recorded in ADR-0003. There is no stored stock value and no endpoint that edits or deletes a movement.
- There is a products module and a movements module. As in the existing features, routers handle HTTP and validation, and separate functions hold the database logic and return the reason for a refusal.
- The new routers are registered after the session check. There is no role check: both roles have the same rights here.
- Errors keep the existing shape, `{ "error": "<message>" }`.

### API

| Endpoint | Success | Refusals |
| --- | --- | --- |
| `GET /products` | `200`, all products | |
| `POST /products` | `201`, the product | `400`, `409` SKU taken |
| `PATCH /products/:id` | `200`, the product | `400`, `404`, `409` SKU taken, `409` unit change with movements |
| `DELETE /products/:id` | `204` | `404`, `409` product has movements |
| `POST /products/:id/receipts` | `201`, movement and stock | `400`, `404` |
| `POST /products/:id/issues` | `201`, movement and stock | `400`, `404`, `409` not enough stock |
| `GET /products/:id/movements` | `200`, movements of the product | `404` |

All of them respond `401` without a session.

- A product is `{ id, name, sku, unit, stock }`, in every response that contains one.
- A movement is `{ id, type, quantity, note, recordedAt, recordedBy }`. `type` is `receipt` or `issue`, `quantity` is always positive, `note` is `null` when absent, `recordedAt` is an ISO 8601 UTC time, and `recordedBy` is `{ id, username }`.
- Recording a movement takes `{ quantity, note? }` and responds `{ movement, stock }`, where `stock` is the stock after it.
- The `409` for insufficient stock is `{ error, stock }` with the current stock.
- Author and time come from the session and the server clock. The request cannot set them.

### Products

- `name` is required, trimmed, 1-200 characters, and may repeat.
- `sku` is required and unique, 1-64 characters: Latin letters, digits, `.`, `_`, `-`, `/`. It is converted to upper case before it is stored and compared.
- `unit` is required and is one of `pcs`, `kg`, `l`, `m`.
- `PATCH` accepts any non-empty subset of `name`, `sku` and `unit`; an omitted field does not change. Sending the current unit of a product with movements is not a change and is allowed.
- Products are ordered by name using Ukrainian collation, because SQLite's default order misplaces Ukrainian letters. Equal names are ordered by SKU.

### Movements

- `quantity` is a JSON number greater than 0 and at most 1,000,000, with at most three decimal places. For `pcs` it must be whole. More precise values are refused, not rounded.
- `note` is optional text of up to 500 characters after trimming. An empty note is stored as absent.
- Quantities are stored and summed as whole thousandths of the unit, so sums are exact. The API accepts and returns ordinary numbers such as `1.25`.
- The stock check and the insertion of an issue happen in one immediate transaction. So do the check for movements and the unit change or deletion that depends on it.
- History is ordered from the most recently recorded movement and returned in full.

### Schema

- New `products` table: name, SKU (unique) and unit.
- New `movements` table: product, type, quantity in thousandths, note, time and the user who recorded it. Product and user are foreign keys, and there is an index by product.
- Database checks back up the allowed units, the movement types and the positive quantity.
- The migration is generated with the existing command and applied at startup.

### Documentation

- The README describes the new endpoints and no longer says that inventory endpoints are still to come.

## Testing Decisions

- Good tests check behaviour visible to an API client: status codes, response bodies and what later requests return. They do not check tables, SQL, thousandths or internal functions.
- There is one seam, the HTTP API: requests go through `supertest` to the application created with a real temporary SQLite database. No new seam is added.
- Prior art: the existing tests of users and invitations, which use the same seam, the shared test database helper, and a real login and registration to obtain sessions.
- Products are tested for creation, partial changes, deletion, validation limits, SKU normalisation and uniqueness, and the refusals for products with movements.
- Movements are tested for receipts, issues, validation limits, whole pieces, issuing exactly all stock, and a refused issue that leaves stock and history unchanged.
- Stock is tested only through API responses, including fractions that binary floating point adds inexactly, such as 0.1 + 0.2.
- History is tested for order, author, time, note, and the author's name after they are disabled.
- Parallel issues that together exceed the stock are tested with simultaneous requests. Protection against another process comes from the transaction and has no separate test.
- Every endpoint is tested for `401` without a session, and employees are shown to have full access.

## Out of Scope

- Several warehouses, storage locations and transfers.
- Documents that group several products into one receipt or issue.
- Prices, costs, suppliers and customers.
- A fixed list of issue reasons, and reports based on it.
- Backdated movements, and editing or deleting movements.
- Archiving or hiding products that are no longer sold.
- Search, filters and pagination in the product list and the history.
- Protection against a request sent twice: the duplicate is visible in the history and is corrected by an opposite movement.
- Units defined by users, and conversion between units.

## Further Notes

- Renaming a product or changing its SKU also affects how its past movements are read, because they refer to the product and do not keep its old name.
- Optional pagination parameters and idempotency keys can be added later without breaking existing clients.
