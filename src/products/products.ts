import type { Database } from '../db/client.js';
import { products } from '../db/schema.js';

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
  return created && withStock(created);
}

/** Lists products by name and then by SKU. */
export function listProducts(db: Database) {
  // SQLite would misplace Ukrainian letters, so names are ordered here. The
  // sort is stable, which keeps equal names ordered by SKU.
  return db
    .select()
    .from(products)
    .orderBy(products.sku)
    .all()
    .sort((a, b) => nameCollator.compare(a.name, b.name))
    .map(withStock);
}

/** There are no movements yet, so every product has zero stock. */
function withStock(product: Product) {
  return { ...product, stock: 0 };
}
