/**
 * Display formatting helpers for currency and numbers.
 */
export function formatRupees(amount: number): string {
  return `Rs. ${amount.toLocaleString("en-PK")}`;
}
