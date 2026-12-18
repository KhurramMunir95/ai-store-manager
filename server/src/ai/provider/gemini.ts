/**
 * Google Gemini implementation of LLMProvider using the official @google/genai SDK.
 * This is the only file in the codebase that imports @google/genai.
 */
import {
  GoogleGenAI,
  type Content,
  type FunctionDeclaration,
  type Part,
} from "@google/genai";
import type {
  ChatMessage,
  LLMChatArgs,
  LLMChatResponse,
  LLMProvider,
  ToolCall,
  ToolDefinition,
} from "./types.js";

export interface GeminiProviderOptions {
  apiKey: string;
  model: string;
}

function toFunctionDeclarations(
  tools: ToolDefinition[]
): FunctionDeclaration[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    parametersJsonSchema: tool.parameters,
  }));
}

function toGeminiResponseObject(result: unknown): Record<string, unknown> {
  if (typeof result === "object" && result !== null && !Array.isArray(result)) {
    const obj = result as Record<string, unknown>;
    if ("output" in obj || "error" in obj) {
      return obj;
    }
    return { output: obj };
  }
  return { output: result };
}

function toGeminiContents(messages: ChatMessage[]): Content[] {
  const contents: Content[] = [];

  for (const message of messages) {
    if (message.role === "user" || message.role === "assistant") {
      contents.push({
        role: message.role === "assistant" ? "model" : "user",
        parts: [{ text: message.content }],
      });
      continue;
    }

    if (message.role === "assistant_tool_calls") {
      const parts: Part[] = message.toolCalls.map((call) => ({
        functionCall: {
          ...(call.id ? { id: call.id } : {}),
          name: call.name,
          args: call.args,
        },
        ...(call.thoughtSignature
          ? { thoughtSignature: call.thoughtSignature }
          : {}),
      }));
      contents.push({ role: "model", parts });
      continue;
    }

    if (message.role !== "tool_result") {
      continue;
    }

    // Group consecutive tool_result messages into a single user turn for Gemini.
    const responsePart: Part = {
      functionResponse: {
        ...(message.toolCallId ? { id: message.toolCallId } : {}),
        name: message.name,
        response: toGeminiResponseObject(message.result),
      },
    };

    const previous = contents[contents.length - 1];
    if (
      previous &&
      previous.role === "user" &&
      previous.parts?.some((part) => part.functionResponse !== undefined)
    ) {
      previous.parts.push(responsePart);
    } else {
      contents.push({ role: "user", parts: [responsePart] });
    }
  }

  return contents;
}

export class GeminiLLMProvider implements LLMProvider {
  private readonly ai: GoogleGenAI;
  private readonly model: string;

  constructor(options: GeminiProviderOptions) {
    this.ai = new GoogleGenAI({ apiKey: options.apiKey });
    this.model = options.model;
  }

  async chat(args: LLMChatArgs): Promise<LLMChatResponse> {
    const functionDeclarations = toFunctionDeclarations(args.tools);
    const contents = toGeminiContents(args.messages);

    const response = await this.ai.models.generateContent({
      model: this.model,
      contents,
      config: {
        systemInstruction: args.system,
        ...(functionDeclarations.length > 0
          ? { tools: [{ functionDeclarations }] }
          : {}),
      },
    });

    const candidateParts = response.candidates?.[0]?.content?.parts ?? [];
    const partToolCalls: ToolCall[] = [];

    for (const part of candidateParts) {
      if (part.functionCall?.name) {
        partToolCalls.push({
          ...(part.functionCall.id ? { id: part.functionCall.id } : {}),
          name: part.functionCall.name,
          args: part.functionCall.args ?? {},
          ...(part.thoughtSignature
            ? { thoughtSignature: part.thoughtSignature }
            : {}),
        });
      }
    }

    if (partToolCalls.length > 0) {
      return { toolCalls: partToolCalls };
    }

    const rawCalls = response.functionCalls;
    if (rawCalls && rawCalls.length > 0) {
      const toolCalls: ToolCall[] = [];
      for (const call of rawCalls) {
        if (!call.name) continue;
        toolCalls.push({
          ...(call.id ? { id: call.id } : {}),
          name: call.name,
          args: call.args ?? {},
        });
      }
      if (toolCalls.length > 0) {
        return { toolCalls };
      }
    }

    return {
      text: response.text ?? "",
    };
  }
}
