import Decimal from 'decimal.js';

// DTO amounts remain decimal strings from the JSON source, including scientific notation.
// Round only for the existing two-decimal display; never sum or rescale contract amounts.
export function contractSar(value, ar = false) {
  if (value === null || value === undefined || value === '') return '—';
  try {
    const amount = new Decimal(value);
    if (!amount.isFinite()) return '—';
    const [whole, fraction] = amount.toFixed(2, Decimal.ROUND_HALF_UP).split('.');
    const decimals = fraction.replace(/0+$/, '');
    return `${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}${decimals ? `.${decimals}` : ''} ${ar ? 'ريال' : 'SAR'}`;
  } catch { return '—'; }
}
