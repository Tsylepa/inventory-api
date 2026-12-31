import express, { Router } from 'express';
import type { Database } from '../db/client.js';
import { createProduct, listProducts, type NewProduct } from './products.js';
import {
  isUnit,
  nameProblem,
  normalizeSku,
  skuProblem,
  units,
} from './validation.js';

/** Must be registered after requireSession. */
export function createProductRouter(db: Database) {
  const router = Router();

  router.get('/products', (_req, res) => {
    res.json(listProducts(db));
  });

  router.post('/products', express.json(), (req, res) => {
    const { product, error } = parseNewProduct(req.body);
    if (error !== undefined) {
      res.status(400).json({ error });
      return;
    }
    const created = createProduct(db, product);
    if (!created) {
      res.status(409).json({ error: 'SKU is taken' });
      return;
    }
    res.status(201).json(created);
  });

  return router;
}

/** Returns a normalized product, or an error that names the invalid field. */
function parseNewProduct(
  body: Record<string, unknown> | undefined,
):
  | { product: NewProduct; error?: undefined }
  | { product?: undefined; error: string } {
  const { name, sku, unit } = body ?? {};

  if (typeof name !== 'string') return { error: 'name is required' };
  const trimmedName = name.trim();
  const badName = nameProblem(trimmedName);
  if (badName) return { error: `name ${badName}` };

  if (typeof sku !== 'string') return { error: 'sku is required' };
  const badSku = skuProblem(sku);
  if (badSku) return { error: `sku ${badSku}` };

  if (!isUnit(unit)) {
    return { error: `unit must be one of: ${units.join(', ')}` };
  }

  return { product: { name: trimmedName, sku: normalizeSku(sku), unit } };
}
