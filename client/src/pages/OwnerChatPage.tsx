/**
 * Owner AI Assistant chat page with quick suggestion chips and tool-call transparency.
 */
import { useMutation } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import {
  sendOwnerChatMessage,
  type ChatHistoryMessage,
} from "../api/chat.js";
import { ApiError } from "../api/client.js";

interface DisplayMessage extends ChatHistoryMessage {
  id: string;
  toolsCalled?: string[];
}

const SUGGESTION_CHIPS = [
  "Low stock items",
  "Top sellers this week",
  "What is about to run out?",
  "Today's profit",
  "Lays chips kitni bachi hain?",
  "Reorder suggestions",
];

export function OwnerChatPage() {
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const chatMutation = useMutation({
    mutationFn: ({
      message,
      history,
    }: {
      message: string;
      history: ChatHistoryMessage[];
    }) => sendOwnerChatMessage({ message, history }),
    onSuccess: (data) => {
      setErrorMessage(null);
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: data.reply,
          toolsCalled: data.toolsCalled,
        },
      ]);
    },
    onError: (err: unknown) => {
      setErrorMessage(
        err instanceof ApiError ? err.message : "Failed to reach AI assistant"
      );
    },
  });

  function sendText(text: string): void {
    const trimmed = text.trim();
    if (!trimmed || chatMutation.isPending) {
      return;
    }

    setErrorMessage(null);
    const history: ChatHistoryMessage[] = messages
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [
      ...prev,
      { id: `user-${Date.now()}`, role: "user", content: trimmed },
    ]);
    setInput("");

    chatMutation.mutate({ message: trimmed, history });
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>): void {
    event.preventDefault();
    sendText(input);
  }

  return (
    <section className="mx-auto flex max-w-4xl flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Owner AI Chat</h1>
          <p className="text-sm text-slate-600">
            Ask in English, Roman Urdu, or Urdu — all numbers come directly from
            store data.
          </p>
        </div>

        {messages.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              setMessages([]);
              setErrorMessage(null);
            }}
            className="rounded-md border border-slate-300 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Clear Chat
          </button>
        ) : null}
      </div>

      {/* Suggestion Chips */}
      <div className="flex flex-wrap gap-2">
        {SUGGESTION_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            disabled={chatMutation.isPending}
            onClick={() => sendText(chip)}
            className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-2xs hover:border-slate-400 hover:bg-slate-50 disabled:opacity-50"
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Chat Thread */}
      <div className="flex min-h-[380px] max-h-[60vh] flex-col gap-3 overflow-y-auto rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        {messages.length === 0 ? (
          <div className="my-auto text-center text-sm text-slate-500">
            Ask a question above or tap one of the quick prompts to inspect
            stock, sales, returns, or profit.
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col ${
                msg.role === "user" ? "items-end" : "items-start"
              }`}
            >
              <div
                className={`max-w-[85%] whitespace-pre-wrap rounded-2xl px-4 py-2.5 text-sm ${
                  msg.role === "user"
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-900"
                }`}
              >
                {msg.content}
              </div>
              {msg.toolsCalled && msg.toolsCalled.length > 0 ? (
                <div className="mt-1 flex flex-wrap gap-1 px-1">
                  {Array.from(new Set(msg.toolsCalled)).map((toolName) => (
                    <span
                      key={toolName}
                      className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] text-slate-500"
                    >
                      tool: {toolName}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ))
        )}

        {chatMutation.isPending ? (
          <div className="self-start rounded-2xl bg-slate-100 px-4 py-2.5 text-sm text-slate-500">
            Thinking...
          </div>
        ) : null}
      </div>

      {errorMessage ? (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {errorMessage}
        </div>
      ) : null}

      <form onSubmit={handleSubmit} className="flex gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask about stock, top sellers, returns, or profit..."
          maxLength={1000}
          className="flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm focus:border-slate-900 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim() || chatMutation.isPending}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          Send
        </button>
      </form>
    </section>
  );
}
