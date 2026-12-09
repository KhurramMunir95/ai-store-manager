/**
 * Mongoose model for the store profile (single shop in v1).
 * Holds public shop contact info and currency settings.
 */
import { Schema, model, type HydratedDocument, type InferSchemaType } from "mongoose";

const shopSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    phone: {
      type: String,
      required: true,
      trim: true,
    },
    address: {
      type: String,
      default: "",
      trim: true,
    },
    openingHours: {
      type: String,
      default: "",
      trim: true,
    },
    publicSlug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    currency: {
      type: String,
      required: true,
      default: "PKR",
      trim: true,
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

export type ShopFields = InferSchemaType<typeof shopSchema>;
export type ShopDocument = HydratedDocument<ShopFields>;

export const Shop = model<ShopFields>("Shop", shopSchema);
