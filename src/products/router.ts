import express, { type Response, Router } from 'express';
import type { Database } from '../db/client.js';
import {
  createProduct,
  deleteProduct,
  listProducts,
  type NewProduct,
  updateProduct,
} from './products.js';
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
      respondSkuTaken(res);
      return;
    }
    res.status(201).json(created);
  });

  router.patch('/products/:id', express.json(), (req, res) => {
    const { changes, error } = parseProductChanges(req.body);
    if (error !== undefined) {
      res.status(400).json({ error });
      return;
    }
    if (Object.keys(changes).length === 0) {
      res
        .status(400)
        .json({ error: 'at least one of name, sku and unit is required' });
      return;
    }

    const { refusal, product } = updateProduct(
      db,
      Number(req.params.id),
      changes,
    );
    if (refusal === 'unknown product') {
      respondUnknownProduct(res);
      return;
    }
    if (refusal === 'SKU is taken') {
      respondSkuTaken(res);
      return;
    }
    if (refusal === 'unit is in use') {
      res.status(409).json({
        error: 'The unit of a product with movements cannot be changed',
      });
      return;
    }
    res.json(product);
  });

  router.delete('/products/:id', (req, res) => {
    const refusal = deleteProduct(db, Number(req.params.id));
    if (refusal === 'unknown product') {
      respondUnknownProduct(res);
      return;
    }
    if (refusal === 'has movements') {
      res
        .status(409)
        .json({ error: 'A product with movements cannot be deleted' });
      return;
    }
    res.status(204).end();
  });

  return router;
}

export function respondUnknownProduct(res: Response) {
  res.status(404).json({ error: 'No such product' });
}

function respondSkuTaken(res: Response) {
  res.status(409).json({ error: 'SKU is taken' });
}

/** Returns a normalized product, or an error that names the invalid field. */
function parseNewProduct(
  body: Record<string, unknown> | undefined,
):
  | { product: NewProduct; error?: undefined }
  | { product?: undefined; error: string } {
  const { changes, error } = parseProductChanges(body);
  if (error !== undefined) return { error };

  const { name, sku, unit } = changes;
  if (name === undefined) return { error: 'name is required' };
  if (sku === undefined) return { error: 'sku is required' };
  if (unit === undefined) return { error: 'unit is required' };
  return { product: { name, sku, unit } };
}

/**
 * Returns the normalized fields that the body has, or an error that names the
 * invalid field.
 */
function parseProductChanges(
  body: Record<string, unknown> | undefined,
):
  | { changes: Partial<NewProduct>; error?: undefined }
  | { changes?: undefined; error: string } {
  const { name, sku, unit } = body ?? {};
  const changes: Partial<NewProduct> = {};

  if (name !== undefined) {
    if (typeof name !== 'string') return { error: 'name must be text' };
    const trimmedName = name.trim();
    const badName = nameProblem(trimmedName);
    if (badName) return { error: `name ${badName}` };
    changes.name = trimmedName;
  }

  if (sku !== undefined) {
    if (typeof sku !== 'string') return { error: 'sku must be text' };
    const badSku = skuProblem(sku);
    if (badSku) return { error: `sku ${badSku}` };
    changes.sku = normalizeSku(sku);
  }

  if (unit !== undefined) {
    if (!isUnit(unit)) {
      return { error: `unit must be one of: ${units.join(', ')}` };
    }
    changes.unit = unit;
  }

  return { changes };
}
