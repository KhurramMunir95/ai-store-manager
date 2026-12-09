/**
 * Mongoose model for store products.
 * Prices are stored as whole rupee integers; soft-delete uses isActive = false.
 */
import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";

const productSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    size: {
      type: String,
      default: "",
      trim: true,
    },
    category: {
      type: String,
      default: "",
      trim: true,
    },
    aliases: {
      type: [String],
      default: [],
    },
    sku: {
      type: String,
      trim: true,
      default: undefined,
    },
    costPrice: {
      type: Number,
      required: true,
      min: 0,
    },
    salePrice: {
      type: Number,
      required: true,
      min: 0,
    },
    stockQty: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    reorderLevel: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
    },
    isDemo: {
      type: Boolean,
      required: true,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

productSchema.index({ name: "text" });
productSchema.index({ isActive: 1, name: 1 });
productSchema.index({ isDemo: 1 });
productSchema.index({ sku: 1 }, { unique: true, sparse: true });

export type ProductFields = InferSchemaType<typeof productSchema>;
export type ProductDocument = HydratedDocument<ProductFields>;

export const Product = model<ProductFields>("Product", productSchema);
