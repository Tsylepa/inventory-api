import { eq, sql } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { movements, products } from '../db/schema.js';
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

/**
 * Records a receipt and returns it with the stock after it, or returns why it
 * was refused.
 */
export function recordReceipt(
  db: Database,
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

      const { id, type, recordedAt } = tx
        .insert(movements)
        .values({
          productId,
          type: 'receipt',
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

function findStock(db: Pick<Database, 'select'>, productId: number) {
  const row = db
    .select({ stock: stockSum })
    .from(movements)
    .where(eq(movements.productId, productId))
    .get();
  return row?.stock ?? 0;
}
