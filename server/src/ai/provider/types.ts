/**
 * Provider-agnostic AI types and LLMProvider interface.
 * Only provider adapters (e.g. gemini.ts) know about vendor SDKs.
 */
export type ToolPropertyType =
  | "string"
  | "number"
  | "integer"
  | "boolean"
  | "array";

export interface ToolPropertySchema {
  type: ToolPropertyType;
  description?: string;
  enum?: readonly string[];
  items?: { type: "string" | "number" };
}

export interface ToolParameterSchema {
  type: "object";
  properties: Record<string, ToolPropertySchema>;
  required?: readonly string[];
}

export interface ToolDefinition {
  name: string;
  description: string;
  parameters: ToolParameterSchema;
}

export interface ToolCall {
  id?: string;
  name: string;
  args: Record<string, unknown>;
  // Optional provider-opaque signature (e.g. Gemini thinking models' thoughtSignature)
  // that must be echoed back in multi-turn tool calls.
  thoughtSignature?: string;
}

export type ChatMessage =
  | {
      role: "user" | "assistant";
      content: string;
    }
  | {
      role: "assistant_tool_calls";
      toolCalls: ToolCall[];
    }
  | {
      role: "tool_result";
      toolCallId?: string;
      name: string;
      result: unknown;
    };

export interface LLMChatArgs {
  system: string;
  messages: ChatMessage[];
  tools: ToolDefinition[];
}

export interface LLMChatResponse {
  text?: string;
  toolCalls?: ToolCall[];
}

export interface LLMProvider {
  chat(args: LLMChatArgs): Promise<LLMChatResponse>;
}
