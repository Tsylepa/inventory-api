# Inventory

Tracks the inventory of a small shop and the people who work with it.

## Language

**User**:
A person who can log in to the API. Every user has exactly one role: employee or administrator.
_Avoid_: Account, member

**Employee**:
A user who works with the shop's inventory.
_Avoid_: Warehouse worker, staff

**Administrator**:
The single user who can do everything an employee can, and also invites employees and controls their access.
_Avoid_: Admin user, owner, manager

**Invitation**:
A single-use permission to register as an employee, created by the administrator. It expires after seven days and can be revoked before it is used.
_Avoid_: Registration code

**Invitation code**:
The secret that proves a person holds an invitation. The administrator passes it on directly or inside an invitation link.
_Avoid_: Registration code, token

**Session**:
A period during which a user stays logged in on one device. It starts at login or registration and ends seven days later, or earlier if it is revoked. A user can have several at once.
_Avoid_: Token, login

**Product**:
A kind of goods the shop keeps in stock, with a name, an SKU and a unit.
_Avoid_: Item, good, article

**SKU**:
The code, chosen by the shop, that identifies one product. No two products share an SKU, and letter case does not distinguish them.
_Avoid_: Article, product code, barcode

**Unit**:
The measure in which a product's quantities are expressed: pieces, kilograms, litres or metres.
_Avoid_: Unit of measure, UOM

**Movement**:
A permanent record that a quantity of one product entered or left the stock, made by one user. It is either a receipt or an issue; a mistaken one is corrected by an opposite movement.
_Avoid_: Transaction, operation, stock change

**Receipt**:
A movement that adds a quantity of a product to the stock.
_Avoid_: Delivery, purchase, arrival

**Issue**:
A movement that takes a quantity of a product out of the stock for any reason, including sale, damage and loss.
_Avoid_: Write-off, sale, shipment

**Stock**:
The quantity of a product the shop has now: all its receipts minus all its issues. It is never negative.
_Avoid_: Balance, remainder, inventory level
