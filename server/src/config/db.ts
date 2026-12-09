/**
 * Manages the MongoDB connection via Mongoose and exposes connection state.
 * Never logs the connection URI so credentials cannot leak into logs.
 */
import mongoose from "mongoose";

export type DatabaseStatus =
  | "disconnected"
  | "connected"
  | "connecting"
  | "disconnecting";

const READY_STATE_MAP: Record<number, DatabaseStatus> = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

export function getDatabaseStatus(): DatabaseStatus {
  return READY_STATE_MAP[mongoose.connection.readyState] ?? "disconnected";
}

export async function connectDatabase(mongoUri: string): Promise<void> {
  if (mongoose.connection.readyState === 1) {
    return;
  }
  await mongoose.connect(mongoUri);
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState === 0) {
    return;
  }
  await mongoose.disconnect();
}
