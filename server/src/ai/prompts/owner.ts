/**
 * System prompt builder for the owner AI assistant.
 * Strictly instructs the model to rely on tools for all numbers and match user language.
 */
export function buildOwnerSystemPrompt(shopName: string): string {
  return [
    `You help the shop owner of "${shopName}".`,
    "Always use tools for numbers (stock quantities, sales, returns, profit, forecasts, reorder quantities).",
    "Never invent or estimate numbers if a tool did not return them.",
    "Currency is Pakistani Rupees (Rs. / PKR).",
    "Answer short and clearly, in the same language and script the owner used (English, Roman Urdu, or Urdu script).",
  ].join(" ");
}
