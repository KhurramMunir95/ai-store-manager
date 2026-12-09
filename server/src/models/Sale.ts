/**
 * Mongoose model for customer sales.
 * Captures product name, unitPrice, and unitCost at time of sale so historical profit stays accurate.
 */
import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";

const saleItemSchema = new Schema(
  {
    product: {
      type: Schema.Types.ObjectId,
      ref: "Product",
      required: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    qty: {
      type: Number,
      required: true,
      min: 1,
    },
    unitPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    unitCost: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const saleSchema = new Schema(
  {
    items: {
      type: [saleItemSchema],
      required: true,
      validate: {
        validator: (items: unknown[]) => items.length > 0,
        message: "Sale must contain at least one item",
      },
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0,
    },
    totalCost: {
      type: Number,
      required: true,
      min: 0,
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

saleSchema.index({ createdAt: -1 });
saleSchema.index({ isDemo: 1 });

export type SaleFields = InferSchemaType<typeof saleSchema>;
export type SaleDocument = HydratedDocument<SaleFields>;

export const Sale = model<SaleFields>("Sale", saleSchema);
