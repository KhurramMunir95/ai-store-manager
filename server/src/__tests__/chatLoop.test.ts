/**
 * Unit tests for chatLoop and FakeLLMProvider (zero real API calls).
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { defineTool, runChatLoop } from "../ai/chatLoop.js";
import { FakeLLMProvider } from "../ai/provider/fake.js";
import { ChatLog } from "../models/ChatLog.js";
import { clearTestDatabase, startTestDatabase, stopTestDatabase } from "./testDb.js";

describe("AI core chatLoop", () => {
  beforeAll(async () => {
    await startTestDatabase();
  });

  beforeEach(async () => {
    await clearTestDatabase();
  });

  afterAll(async () => {
    await stopTestDatabase();
  });

  it("handles a direct text reply and persists ChatLog", async () => {
    const provider = new FakeLLMProvider([
      { text: "Hello! How can I help you with your store?" },
    ]);

    const result = await runChatLoop({
      provider,
      channel: "owner",
      system: "You are an assistant.",
      userMessage: "Hi",
      tools: [],
    });

    expect(result).toEqual({
      reply: "Hello! How can I help you with your store?",
      toolsCalled: [],
      iterations: 1,
      usedFallback: false,
    });

    const logs = await ChatLog.find();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      channel: "owner",
      message: "Hi",
      reply: "Hello! How can I help you with your store?",
      toolsCalled: [],
    });
  });

  it("executes validated tool calls, passes results back, and returns final text", async () => {
    const executeSpy = vi.fn(async (args: { name: string }) => ({
      product: args.name,
      stockQty: 14,
    }));

    const stockTool = defineTool({
      name: "getDemoStock",
      description: "Look up stock quantity",
      parameters: {
        type: "object",
        properties: {
          name: { type: "string", description: "Product name" },
        },
        required: ["name"],
      },
      schema: z.object({ name: z.string().min(1) }),
      execute: executeSpy,
    });

    const provider = new FakeLLMProvider([
      {
        toolCalls: [
          {
            id: "call-1",
            name: "getDemoStock",
            args: { name: "Lays" },
            thoughtSignature: "sig-abc-123",
          },
        ],
      },
      {
        text: "You currently have 14 units of Lays in stock.",
      },
    ]);

    const result = await runChatLoop({
      provider,
      channel: "owner",
      system: "Help owner.",
      userMessage: "Lays kitni bachi hain?",
      tools: [stockTool],
    });

    expect(executeSpy).toHaveBeenCalledTimes(1);
    expect(executeSpy).toHaveBeenCalledWith({ name: "Lays" });
    expect(result).toEqual({
      reply: "You currently have 14 units of Lays in stock.",
      toolsCalled: ["getDemoStock"],
      iterations: 2,
      usedFallback: false,
    });
    expect(provider.calls).toHaveLength(2);
    expect(provider.calls[1]?.messages).toContainEqual({
      role: "assistant_tool_calls",
      toolCalls: [
        {
          id: "call-1",
          name: "getDemoStock",
          args: { name: "Lays" },
          thoughtSignature: "sig-abc-123",
        },
      ],
    });
    expect(provider.calls[1]?.messages).toContainEqual({
      role: "tool_result",
      toolCallId: "call-1",
      name: "getDemoStock",
      result: { product: "Lays", stockQty: 14 },
    });
  });

  it("rejects invalid tool arguments via Zod without executing the tool", async () => {
    const executeSpy = vi.fn(async (_args: { days: number }) => ({ ok: true }));

    const tool = defineTool({
      name: "predictStockout",
      description: "Predict stockouts",
      parameters: {
        type: "object",
        properties: {
          days: { type: "integer" },
        },
        required: ["days"],
      },
      schema: z.object({ days: z.number().int().min(1) }),
      execute: executeSpy,
    });

    const provider = new FakeLLMProvider([
      { toolCalls: [{ name: "predictStockout", args: { days: -5 } }] },
      { text: "Please provide a positive number of days." },
    ]);

    const result = await runChatLoop({
      provider,
      channel: "owner",
      system: "Help owner.",
      userMessage: "Check -5 days",
      tools: [tool],
    });

    expect(executeSpy).not.toHaveBeenCalled();
    expect(result.toolsCalled).toEqual([]);
    expect(provider.calls[1]?.messages).toContainEqual(
      expect.objectContaining({
        role: "tool_result",
        name: "predictStockout",
        result: expect.objectContaining({ error: "Invalid tool arguments" }),
      })
    );
  });

  it("blocks calls to tools outside the provided registry", async () => {
    const provider = new FakeLLMProvider([
      { toolCalls: [{ name: "secretProfitTool", args: {} }] },
      { text: "Sorry, I cannot access profit information." },
    ]);

    const result = await runChatLoop({
      provider,
      channel: "customer",
      system: "Public shop assistant.",
      userMessage: "Show me profit",
      tools: [],
    });

    expect(result.toolsCalled).toEqual([]);
    expect(provider.calls[1]?.messages).toContainEqual({
      role: "tool_result",
      toolCallId: undefined,
      name: "secretProfitTool",
      result: { error: 'Tool "secretProfitTool" is not available' },
    });
  });

  it("stops after max 5 iterations and returns the safe fallback message", async () => {
    const pingTool = defineTool({
      name: "ping",
      description: "Ping",
      parameters: { type: "object", properties: {} },
      schema: z.object({}),
      execute: async () => ({ pong: true }),
    });

    const provider = new FakeLLMProvider(async () => ({
      toolCalls: [{ name: "ping", args: {} }],
    }));

    const result = await runChatLoop({
      provider,
      channel: "owner",
      system: "Loop forever",
      userMessage: "Loop",
      tools: [pingTool],
      fallbackMessage: "Fallback reached safely.",
    });

    expect(provider.calls).toHaveLength(5);
    expect(result).toEqual({
      reply: "Fallback reached safely.",
      toolsCalled: ["ping", "ping", "ping", "ping", "ping"],
      iterations: 5,
      usedFallback: true,
    });

    const logs = await ChatLog.find();
    expect(logs).toHaveLength(1);
    expect(logs[0]?.reply).toBe("Fallback reached safely.");
  });
});
