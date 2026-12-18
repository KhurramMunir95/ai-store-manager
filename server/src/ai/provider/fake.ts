/**
 * Deterministic fake LLMProvider for unit and integration tests.
 * Never makes real network/API calls and records every invocation for assertions.
 */
import type { LLMChatArgs, LLMChatResponse, LLMProvider } from "./types.js";

export type FakeChatHandler = (args: LLMChatArgs) => Promise<LLMChatResponse> | LLMChatResponse;

export class FakeLLMProvider implements LLMProvider {
  private readonly responses: LLMChatResponse[];
  private readonly handler: FakeChatHandler | null;
  public readonly calls: LLMChatArgs[] = [];

  constructor(script: LLMChatResponse[] | FakeChatHandler) {
    if (typeof script === "function") {
      this.responses = [];
      this.handler = script;
    } else {
      this.responses = [...script];
      this.handler = null;
    }
  }

  async chat(args: LLMChatArgs): Promise<LLMChatResponse> {
    this.calls.push({
      system: args.system,
      messages: [...args.messages],
      tools: [...args.tools],
    });

    if (this.handler) {
      return this.handler(args);
    }

    const next = this.responses.shift();
    if (!next) {
      return { text: "No further scripted response." };
    }
    return next;
  }
}
