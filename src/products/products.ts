import { eq, getTableColumns } from 'drizzle-orm';
import type { Database } from '../db/client.js';
import { movements, products } from '../db/schema.js';
import { stockSum } from '../movements/movements.js';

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
