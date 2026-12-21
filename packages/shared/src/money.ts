/**
 * Format an integer amount in paise as Indian Rupees (INR).
 * Never accepts floats; rounds if needed only as a defensive guard,
 * though callers must pass integer paise.
 */
export function formatINR(paise: number): string {
  if (!Number.isInteger(paise)) {
    throw new RangeError(`Expected integer paise, received: ${paise}`);
  }
  const rupees = paise / 100;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: paise % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(rupees);
}

/**
 * Convert a rupee amount (number or numeric string with up to 2 decimals)
 * into integer paise without floating-point drift.
 */
export function rupeesToPaise(rupees: number | string): number {
  const raw = typeof rupees === 'number' ? rupees.toString() : rupees.trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(raw)) {
    throw new RangeError(`Invalid rupee amount: "${rupees}"`);
  }
  const negative = raw.startsWith('-');
  const unsigned = negative ? raw.slice(1) : raw;
  const [wholePart = '0', fracPart = ''] = unsigned.split('.');
  const paddedFrac = fracPart.padEnd(2, '0');
  const paise = Number(wholePart) * 100 + Number(paddedFrac);
  return negative ? -paise : paise;
}

/**
 * Round half up on integer paise for percentage calculations (discounts, advance due).
 * E.g. 50% of 101 paise = (101 * 50 + 50) / 100 = 51 paise.
 */
export function roundHalfUpPercent(amountPaise: number, percent: number): number {
  if (!Number.isInteger(amountPaise) || amountPaise < 0) {
    throw new RangeError(`Expected non-negative integer paise, received: ${amountPaise}`);
  }
  if (!Number.isInteger(percent) || percent < 0 || percent > 100) {
    throw new RangeError(`Expected integer percent 0..100, received: ${percent}`);
  }
  return Math.floor((amountPaise * percent + 50) / 100);
}
