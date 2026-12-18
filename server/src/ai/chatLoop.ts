/**
 * Generic tool-calling chat loop shared by owner and customer AI assistants.
 * Validates tool arguments with Zod, enforces a max of 5 iterations, and persists ChatLog.
 */
import { z } from "zod";
import { ChatLog, type ChatChannel } from "../models/ChatLog.js";
import type {
  ChatMessage,
  LLMProvider,
  ToolDefinition,
  ToolParameterSchema,
} from "./provider/types.js";

export const DEFAULT_MAX_ITERATIONS = 5;
export const DEFAULT_FALLBACK_MESSAGE =
  "I could not complete that request right now. Please try rephrasing or check the dashboard directly.";

export interface RegisteredTool {
  definition: ToolDefinition;
  validateAndExecute: (rawArgs: unknown) => Promise<{
    ok: boolean;
    result: unknown;
  }>;
}

export function defineTool<TSchema extends z.ZodTypeAny>(config: {
  name: string;
  description: string;
  parameters: ToolParameterSchema;
  schema: TSchema;
  execute: (args: z.infer<TSchema>) => Promise<unknown>;
}): RegisteredTool {
  return {
    definition: {
      name: config.name,
      description: config.description,
      parameters: config.parameters,
    },
    validateAndExecute: async (rawArgs: unknown) => {
      const parsed = config.schema.safeParse(rawArgs);
      if (!parsed.success) {
        const details = parsed.error.issues
          .map((issue) => `${issue.path.join(".") || "args"}: ${issue.message}`)
          .join("; ");
        return {
          ok: false,
          result: { error: "Invalid tool arguments", details },
        };
      }

      try {
        const output = await config.execute(parsed.data);
        return { ok: true, result: output };
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : "Tool execution failed";
        console.error(`[ai:tool:${config.name}]`, message);
        return {
          ok: false,
          result: { error: message },
        };
      }
    },
  };
}

export interface RunChatLoopOptions {
  provider: LLMProvider;
  channel: ChatChannel;
  system: string;
  userMessage: string;
  history?: Array<{ role: "user" | "assistant"; content: string }>;
  tools: RegisteredTool[];
  maxIterations?: number;
  fallbackMessage?: string;
  saveLog?: boolean;
}

export interface RunChatLoopResult {
  reply: string;
  toolsCalled: string[];
  iterations: number;
  usedFallback: boolean;
}

async function persistChatLog(params: {
  channel: ChatChannel;
  message: string;
  reply: string;
  toolsCalled: string[];
}): Promise<void> {
  await ChatLog.create({
    channel: params.channel,
    message: params.message,
    reply: params.reply,
    toolsCalled: params.toolsCalled,
  });
}

export async function runChatLoop(
  options: RunChatLoopOptions
): Promise<RunChatLoopResult> {
  const maxIterations = options.maxIterations ?? DEFAULT_MAX_ITERATIONS;
  const fallbackMessage = options.fallbackMessage ?? DEFAULT_FALLBACK_MESSAGE;
  const shouldSaveLog = options.saveLog ?? true;

  const toolMap = new Map(
    options.tools.map((tool) => [tool.definition.name, tool])
  );
  const toolDefinitions = options.tools.map((tool) => tool.definition);

  const messages: ChatMessage[] = [
    ...(options.history ?? []),
    { role: "user", content: options.userMessage },
  ];

  const toolsCalled: string[] = [];
  let iterations = 0;

  while (iterations < maxIterations) {
    iterations += 1;

    const response = await options.provider.chat({
      system: options.system,
      messages,
      tools: toolDefinitions,
    });

    if (response.toolCalls && response.toolCalls.length > 0) {
      messages.push({
        role: "assistant_tool_calls",
        toolCalls: response.toolCalls,
      });

      for (const call of response.toolCalls) {
        const registered = toolMap.get(call.name);
        if (!registered) {
          messages.push({
            role: "tool_result",
            toolCallId: call.id,
            name: call.name,
            result: { error: `Tool "${call.name}" is not available` },
          });
          continue;
        }

        const outcome = await registered.validateAndExecute(call.args);
        if (outcome.ok) {
          toolsCalled.push(call.name);
        }

        messages.push({
          role: "tool_result",
          toolCallId: call.id,
          name: call.name,
          result: outcome.result,
        });
      }
      continue;
    }

    const replyText = response.text?.trim() ?? "";
    if (replyText.length > 0) {
      if (shouldSaveLog) {
        await persistChatLog({
          channel: options.channel,
          message: options.userMessage,
          reply: replyText,
          toolsCalled,
        });
      }

      return {
        reply: replyText,
        toolsCalled,
        iterations,
        usedFallback: false,
      };
    }

    break;
  }

  if (shouldSaveLog) {
    await persistChatLog({
      channel: options.channel,
      message: options.userMessage,
      reply: fallbackMessage,
      toolsCalled,
    });
  }

  return {
    reply: fallbackMessage,
    toolsCalled,
    iterations,
    usedFallback: true,
  };
}
