/**
 * Mongoose model for authenticated store users (owner role in v1).
 * Includes a partial unique index on isPrimaryOwner so initial setup is atomic.
 */
import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";

const userSchema = new Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ["owner"],
      default: "owner",
      required: true,
    },
    // Enforces at-most-one initial owner atomically even without MongoDB transactions.
    isPrimaryOwner: {
      type: Boolean,
      default: undefined,
    },
    shop: {
      type: Schema.Types.ObjectId,
      ref: "Shop",
      required: true,
    },
  },
  {
    timestamps: true,
  }
);

userSchema.index(
  { isPrimaryOwner: 1 },
  {
    unique: true,
    partialFilterExpression: { isPrimaryOwner: true },
  }
);

export type UserFields = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<UserFields>;

export const User = model<UserFields>("User", userSchema);
