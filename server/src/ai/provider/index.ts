/**
 * Exports LLMProvider types, adapters, and factory helper.
 */
import { FakeLLMProvider } from "./fake.js";
import { GeminiLLMProvider } from "./gemini.js";
import type { LLMProvider } from "./types.js";

export * from "./fake.js";
export * from "./gemini.js";
export * from "./types.js";

export interface CreateLLMProviderOptions {
  provider: "gemini";
  apiKey: string;
  model: string;
}

export function createLLMProvider(
  options: CreateLLMProviderOptions
): LLMProvider {
  if (options.provider === "gemini") {
    return new GeminiLLMProvider({
      apiKey: options.apiKey,
      model: options.model,
    });
  }

  // Unreachable for current enum; guards future providers.
  return new FakeLLMProvider([]);
}
