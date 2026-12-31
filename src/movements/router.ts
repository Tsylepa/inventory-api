import express, { type RequestHandler, type Response, Router } from 'express';
import type { Database } from '../db/client.js';
import {
  listMovements,
  type MovementDetails,
  type MovementType,
  recordMovement,
} from './movements.js';
import { noteProblem, quantityProblem } from './validation.js';

/** Must be registered after requireSession. */
export function createMovementRouter(db: Database) {
  const router = Router();

  router.post(
    '/products/:id/receipts',
    express.json(),
    createRecordHandler(db, 'receipt'),
  );
  router.post(
    '/products/:id/issues',
    express.json(),
    createRecordHandler(db, 'issue'),
  );

  router.get('/products/:id/movements', (req, res) => {
    const history = listMovements(db, Number(req.params.id));
    if (!history) {
      respondUnknownProduct(res);
      return;
    }
    res.json(history);
  });

  return router;
}

function createRecordHandler(
  db: Database,
  type: MovementType,
): RequestHandler<{ id: string }> {
  return (req, res) => {
    const { details, error } = parseMovementDetails(req.body);
    if (error !== undefined) {
      res.status(400).json({ error });
      return;
    }

    const { refusal, ...recorded } = recordMovement(
      db,
      type,
      Number(req.params.id),
      details,
      res.locals.user,
    );
    if (refusal === 'unknown product') {
      respondUnknownProduct(res);
      return;
    }
    if (refusal === 'fractional pieces') {
      res.status(400).json({
        error: 'quantity must be whole for a product measured in pcs',
      });
      return;
    }
    if (refusal === 'not enough stock') {
      res.status(409).json({ error: 'Not enough stock', ...recorded });
      return;
    }
    res.status(201).json(recorded);
  };
}

function respondUnknownProduct(res: Response) {
  res.status(404).json({ error: 'No such product' });
}

/** Returns normalized details, or an error that names the invalid field. */
function parseMovementDetails(
  body: Record<string, unknown> | undefined,
):
  | { details: MovementDetails; error?: undefined }
  | { details?: undefined; error: string } {
  const { quantity, note = '' } = body ?? {};

  if (typeof quantity !== 'number') {
    return { error: 'quantity is required and must be a number' };
  }
  const badQuantity = quantityProblem(quantity);
  if (badQuantity) return { error: `quantity ${badQuantity}` };

  if (typeof note !== 'string') return { error: 'note must be text' };
  const trimmedNote = note.trim();
  const badNote = noteProblem(trimmedNote);
  if (badNote) return { error: `note ${badNote}` };

  return { details: { quantity, note: trimmedNote || null } };
}
