/**
 * Mongoose model for the stock audit trail.
 * Every stockQty change must write a matching StockMovement document.
 */
import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";

export const STOCK_MOVEMENT_TYPES = [
  "sale",
  "return",
  "restock",
  "adjustment",
] as const;

export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

const stockMovementSchema = new Schema(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    type: {
      type: String,
      enum: STOCK_MOVEMENT_TYPES,
      required: true,
    },
    qtyChange: {
      type: Number,
      required: true,
    },
    note: {
      type: String,
      default: "",
      trim: true,
    },
    isDemo: {
      type: Boolean,
      required: true,
      default: false,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

stockMovementSchema.index({ product: 1, createdAt: -1 });
stockMovementSchema.index({ isDemo: 1 });

export type StockMovementFields = InferSchemaType<typeof stockMovementSchema>;
export type StockMovementDocument = HydratedDocument<StockMovementFields>;

export const StockMovement = model<StockMovementFields>(
  "StockMovement",
  stockMovementSchema
);
