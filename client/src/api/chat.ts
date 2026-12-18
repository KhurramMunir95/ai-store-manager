/**
 * Owner AI chat API client function and message types.
 */
import { apiFetch } from "./client.js";

export interface ChatHistoryMessage {
  role: "user" | "assistant";
  content: string;
}

export interface OwnerChatResponse {
  reply: string;
  toolsCalled: string[];
  usedFallback: boolean;
}

export function sendOwnerChatMessage(payload: {
  message: string;
  history: ChatHistoryMessage[];
}): Promise<OwnerChatResponse> {
  return apiFetch<OwnerChatResponse>("/api/chat/owner", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
