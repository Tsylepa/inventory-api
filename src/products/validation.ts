import { products } from '../db/schema.js';

export type Unit = (typeof units)[number];

const units = products.unit.enumValues;

/** Returns what is wrong with a trimmed name, or undefined if it is valid. */
export function nameProblem(name: string) {
  const { length } = [...name];
  if (length < 1 || length > 200) return 'must be 1-200 characters';
}

/** Returns what is wrong with an SKU, or undefined if it is valid. */
export function skuProblem(sku: string) {
  if (!/^[A-Za-z0-9._/-]{1,64}$/.test(sku)) {
    return 'must be 1-64 characters: Latin letters, digits, ".", "_", "-" or "/"';
  }
}

export function normalizeSku(sku: string) {
  return sku.toUpperCase();
}

export function isUnit(value: unknown): value is Unit {
  return units.some((unit) => unit === value);
}

export const unitProblem = `must be one of: ${units.join(', ')}`;
