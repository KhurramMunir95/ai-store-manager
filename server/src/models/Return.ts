/**
 * Mongoose model for product returns.
 * Tracks whether returned items were put back in stock (restocked: false when damaged).
 */
import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";

const returnSchema = new Schema(
  {
    sale: {
      type: Schema.Types.ObjectId,
      ref: "Sale",
      required: true,
    },
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    productName: {
      type: String,
      required: true,
      trim: true,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
    },
    reason: {
      type: String,
      required: true,
      trim: true,
    },
    restocked: {
      type: Boolean,
      required: true,
    },
    isDemo: {
      type: Boolean,
      required: true,
      default: false,
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  {
    versionKey: false,
  }
);

returnSchema.index({ sale: 1, product: 1 });
returnSchema.index({ createdAt: -1 });
returnSchema.index({ isDemo: 1 });

export type ReturnFields = InferSchemaType<typeof returnSchema>;
export type ReturnDocument = HydratedDocument<ReturnFields>;

export const Return = model<ReturnFields>("Return", returnSchema);
