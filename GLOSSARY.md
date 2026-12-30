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
