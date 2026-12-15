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
