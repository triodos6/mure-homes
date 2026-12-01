/**
 * Central Holiday Discount Configuration & Calculation Engine
 * Single source of truth for site-wide seasonal promotions.
 */

export const HOLIDAY_DISCOUNT = {
  active: true,
  percentage: 30,
  id: 'holiday-2026',
};

const ZERO_DECIMAL_CURRENCIES = new Set(['HUF', 'JPY']);

/**
 * Round an amount according to currency decimal precision.
 * @param {number} amount
 * @param {string} currency
 * @returns {number}
 */
export function roundForCurrency(amount, currency = 'EUR') {
  if (typeof amount !== 'number' || Number.isNaN(amount) || !Number.isFinite(amount)) {
    return 0;
  }
  const curr = (currency || 'EUR').toUpperCase();
  if (ZERO_DECIMAL_CURRENCIES.has(curr)) {
    return Math.round(amount);
  }
  return Math.round(amount * 100) / 100;
}

/**
 * Apply the active Holiday Discount to a resolved original price.
 *
 * @param {number} originalAmount - Pre-discount price in the target currency
 * @param {string} currency - 3-letter ISO currency code
 * @returns {{
 *   price: number,
 *   originalPrice: number,
 *   discountPercent: number,
 *   hasDiscount: boolean,
 *   savings: number,
 * }}
 */
export function applyHolidayDiscount(originalAmount, currency = 'EUR') {
  const safeOriginal = roundForCurrency(Number(originalAmount) || 0, currency);

  if (
    !HOLIDAY_DISCOUNT.active ||
    HOLIDAY_DISCOUNT.percentage <= 0 ||
    HOLIDAY_DISCOUNT.percentage >= 100 ||
    safeOriginal <= 0
  ) {
    return {
      price: safeOriginal,
      originalPrice: safeOriginal,
      discountPercent: 0,
      hasDiscount: false,
      savings: 0,
    };
  }

  const discountPercent = HOLIDAY_DISCOUNT.percentage;
  const discountedRaw = safeOriginal * (1 - discountPercent / 100);
  const price = roundForCurrency(discountedRaw, currency);
  const savings = roundForCurrency(safeOriginal - price, currency);

  return {
    price,
    originalPrice: safeOriginal,
    discountPercent,
    hasDiscount: price < safeOriginal,
    savings,
  };
}
