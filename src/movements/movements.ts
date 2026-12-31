import { desc, eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { movements, products, users } from '../db/schema.js';
import type { User } from '../users/user.js';

/** The stock of a product as an aggregate over its movements. */
export const stockSum = sql`coalesce(sum(
  CASE ${movements.type}
    WHEN 'receipt' THEN ${movements.quantity}
    ELSE -${movements.quantity}
  END
), 0)`.mapWith(movements.quantity);

/** The part of a movement that the user enters. */
export type MovementDetails = Pick<
  typeof movements.$inferSelect,
  'quantity' | 'note'
>;

export type MovementType = (typeof movements.$inferSelect)['type'];

/**
 * Records a movement and returns it with the stock after it, or returns why it
 * was refused.
 */
export function recordMovement(
  db: Database,
  type: MovementType,
  productId: number,
  { quantity, note }: MovementDetails,
  user: User,
) {
  return db.transaction(
    (tx) => {
      const product = tx
        .select({ unit: products.unit })
        .from(products)
        .where(eq(products.id, productId))
        .get();
      if (!product) return { refusal: 'unknown product' } as const;
      if (product.unit === 'pcs' && !Number.isInteger(quantity)) {
        return { refusal: 'fractional pieces' } as const;
      }
      if (type === 'issue') {
        const stock = findStock(tx, productId);
        if (quantity > stock) {
          return { refusal: 'not enough stock', stock } as const;
        }
      }

      const { id, recordedAt } = tx
        .insert(movements)
        .values({
          productId,
          type,
          quantity,
          note,
          recordedAt: new Date(),
          recordedBy: user.id,
        })
        .returning()
        .get();
      const recordedBy = { id: user.id, username: user.username };
      return {
        movement: { id, type, quantity, note, recordedAt, recordedBy },
        stock: findStock(tx, productId),
      };
    },
    { behavior: 'immediate' },
  );
}

/**
 * Lists the movements of a product, from the most recently recorded. Returns
 * undefined if there is no such product.
 */
export function listMovements(db: Database, productId: number) {
  const product = db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, productId))
    .get();
  if (!product) return undefined;

  // Ids grow in the order of recording, while times can repeat.
  return db
    .select({
      id: movements.id,
      type: movements.type,
      quantity: movements.quantity,
      note: movements.note,
      recordedAt: movements.recordedAt,
      recordedBy: { id: users.id, username: users.username },
    })
    .from(movements)
    .innerJoin(users, eq(users.id, movements.recordedBy))
    .where(eq(movements.productId, productId))
    .orderBy(desc(movements.id))
    .all();
}

/** Returns the current stock of a product. */
export function findStock(db: Pick<Database, 'select'>, productId: number) {
  const row = db
    .select({ stock: stockSum })
    .from(movements)
    .where(eq(movements.productId, productId))
    .get();
  return row?.stock ?? 0;
}

export function hasMovements(db: Pick<Database, 'select'>, productId: number) {
  const movement = db
    .select({ id: movements.id })
    .from(movements)
    .where(eq(movements.productId, productId))
    .limit(1)
    .get();
  return movement !== undefined;
}
