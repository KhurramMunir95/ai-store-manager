/**
 * Mongoose model for AI chat audit logs (owner and customer channels).
 * Used for debugging and helping the owner see what customers ask.
 */
import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";

export const CHAT_CHANNELS = ["owner", "customer"] as const;
export type ChatChannel = (typeof CHAT_CHANNELS)[number];

const chatLogSchema = new Schema(
  {
    channel: {
      type: String,
      enum: CHAT_CHANNELS,
      required: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    reply: {
      type: String,
      required: true,
      trim: true,
    },
    toolsCalled: {
      type: [String],
      default: [],
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

chatLogSchema.index({ channel: 1, createdAt: -1 });

export type ChatLogFields = InferSchemaType<typeof chatLogSchema>;
export type ChatLogDocument = HydratedDocument<ChatLogFields>;

export const ChatLog = model<ChatLogFields>("ChatLog", chatLogSchema);
