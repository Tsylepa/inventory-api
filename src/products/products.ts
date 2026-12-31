import { and, eq, getTableColumns, ne } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { movements, products } from '../db/schema.js';
import { findStock, hasMovements, stockSum } from '../movements/movements.js';

const nameCollator = new Intl.Collator('uk');

type Product = typeof products.$inferSelect;
export type NewProduct = Pick<
  typeof products.$inferInsert,
  'name' | 'sku' | 'unit'
>;

/** Returns undefined if the SKU is taken. */
export function createProduct(db: Database, product: NewProduct) {
  // The type of get() leaves out that a skipped insert returns no row.
  const created: Product | undefined = db
    .insert(products)
    .values(product)
    .onConflictDoNothing({ target: products.sku })
    .returning()
    .get();
  // Stock comes only from movements, and a new product has none.
  return created && { ...created, stock: 0 };
}

/** Lists products with their stock, by name and then by SKU. */
export function listProducts(db: Database) {
  // SQLite would misplace Ukrainian letters, so names are ordered here. The
  // sort is stable, which keeps equal names ordered by SKU.
  return db
    .select({ ...getTableColumns(products), stock: stockSum })
    .from(products)
    .leftJoin(movements, eq(movements.productId, products.id))
    .groupBy(products.id)
    .orderBy(products.sku)
    .all()
    .sort((a, b) => nameCollator.compare(a.name, b.name));
}

/**
 * Changes the given fields of a product and returns it with its stock, or
 * returns why it was refused. At least one field must be given.
 */
export function updateProduct(
  db: Database,
  id: number,
  changes: Partial<NewProduct>,
) {
  return db.transaction(
    (tx) => {
      const product = tx
        .select({ unit: products.unit })
        .from(products)
        .where(eq(products.id, id))
        .get();
      if (!product) return { refusal: 'unknown product' } as const;
      if (
        changes.unit !== undefined &&
        changes.unit !== product.unit &&
        hasMovements(tx, id)
      ) {
        return { refusal: 'unit is in use' } as const;
      }
      if (changes.sku !== undefined) {
        const other = tx
          .select({ id: products.id })
          .from(products)
          .where(and(eq(products.sku, changes.sku), ne(products.id, id)))
          .get();
        if (other) return { refusal: 'SKU is taken' } as const;
      }

      const updated = tx
        .update(products)
        .set(changes)
        .where(eq(products.id, id))
        .returning()
        .get();
      return { product: { ...updated, stock: findStock(tx, id) } };
    },
    { behavior: 'immediate' },
  );
}

/**
 * Deletes a product without movements. Returns why it was refused, or undefined
 * if the product is now deleted.
 */
export function deleteProduct(
  db: Database,
  id: number,
): 'unknown product' | 'has movements' | undefined {
  return db.transaction(
    (tx) => {
      if (hasMovements(tx, id)) return 'has movements';
      const { changes } = tx.delete(products).where(eq(products.id, id)).run();
      if (changes === 0) return 'unknown product';
    },
    { behavior: 'immediate' },
  );
}
