/** Returns what is wrong with a quantity, or undefined if it is valid. */
export function quantityProblem(quantity: number) {
  const hasThreeDecimalsAtMost =
    Math.round(quantity * 1000) / 1000 === quantity;
  if (!(quantity > 0 && quantity <= 1_000_000 && hasThreeDecimalsAtMost)) {
    return 'must be greater than 0 and at most 1000000, with at most three decimal places';
  }
}

/** Returns what is wrong with a trimmed note, or undefined if it is valid. */
export function noteProblem(note: string) {
  if ([...note].length > 500) return 'must be at most 500 characters';
}
