/**
 * Authentication business logic: one-time atomic owner setup, login, session lookup, and JWT signing.
 * Never logs passwords, setup keys, or JWTs.
 */
import bcrypt from "bcryptjs";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { Types } from "mongoose";
import type { AuthUser } from "../middleware/auth.js";
import { AppError } from "../middleware/errorHandler.js";
import { Shop } from "../models/Shop.js";
import { User } from "../models/User.js";

export interface PublicUser {
  id: string;
  email: string;
  role: "owner";
  shopId: string;
}

export interface PublicShop {
  id: string;
  name: string;
  phone: string;
  address: string;
  openingHours: string;
  publicSlug: string;
  currency: string;
}

export interface AuthSessionResult {
  user: PublicUser;
  shop: PublicShop;
}

export interface SetupOwnerInput {
  setupKey: string;
  email: string;
  password: string;
  shopName: string;
  phone: string;
  address?: string;
  openingHours?: string;
  publicSlug?: string;
}

function sha256(value: string): Buffer {
  return crypto.createHash("sha256").update(value).digest();
}

function verifySetupKey(provided: string, expected: string | undefined): boolean {
  if (!expected || expected.trim().length === 0) {
    return false;
  }
  return crypto.timingSafeEqual(sha256(provided), sha256(expected));
}

function slugify(value: string): string {
  const cleaned = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return cleaned || "my-shop";
}

function isDuplicateKeyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    "code" in err &&
    (err as { code: unknown }).code === 11000
  );
}

function toPublicShop(shop: {
  _id: Types.ObjectId;
  name: string;
  phone: string;
  address?: string | null;
  openingHours?: string | null;
  publicSlug: string;
  currency: string;
}): PublicShop {
  return {
    id: shop._id.toString(),
    name: shop.name,
    phone: shop.phone,
    address: shop.address ?? "",
    openingHours: shop.openingHours ?? "",
    publicSlug: shop.publicSlug,
    currency: shop.currency,
  };
}

export function signAuthToken(user: AuthUser, jwtSecret: string): string {
  return jwt.sign(
    {
      role: user.role,
      shopId: user.shopId,
      email: user.email,
    },
    jwtSecret,
    {
      subject: user.userId,
      expiresIn: "7d",
    }
  );
}

export async function setupInitialOwner(
  input: SetupOwnerInput,
  expectedSetupKey: string | undefined
): Promise<AuthSessionResult> {
  if (!verifySetupKey(input.setupKey, expectedSetupKey)) {
    throw new AppError(403, "FORBIDDEN", "Invalid or disabled setup key");
  }

  const existingUsers = await User.countDocuments();
  if (existingUsers > 0) {
    throw new AppError(
      403,
      "SETUP_ALREADY_COMPLETED",
      "Initial setup has already been completed"
    );
  }

  const shopId = new Types.ObjectId();
  const passwordHash = await bcrypt.hash(input.password, 10);
  const normalizedEmail = input.email.trim().toLowerCase();

  let createdUserId: Types.ObjectId | null = null;
  try {
    // Partial unique index on isPrimaryOwner guarantees only one concurrent caller succeeds.
    const user = await User.create({
      email: normalizedEmail,
      passwordHash,
      role: "owner",
      isPrimaryOwner: true,
      shop: shopId,
    });
    createdUserId = user._id;

    const shop = await Shop.create({
      _id: shopId,
      name: input.shopName.trim(),
      phone: input.phone.trim(),
      address: input.address?.trim() ?? "",
      openingHours: input.openingHours?.trim() ?? "",
      publicSlug: slugify(input.publicSlug ?? input.shopName),
      currency: "PKR",
    });

    return {
      user: {
        id: user._id.toString(),
        email: user.email,
        role: user.role,
        shopId: shop._id.toString(),
      },
      shop: toPublicShop(shop),
    };
  } catch (err: unknown) {
    if (createdUserId) {
      await User.deleteOne({ _id: createdUserId });
    }
    if (isDuplicateKeyError(err)) {
      throw new AppError(
        403,
        "SETUP_ALREADY_COMPLETED",
        "Initial setup has already been completed"
      );
    }
    throw err;
  }
}

export async function loginOwner(
  email: string,
  password: string
): Promise<AuthSessionResult> {
  const normalizedEmail = email.trim().toLowerCase();
  const user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash);
  if (!passwordMatches) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password");
  }

  const shop = await Shop.findById(user.shop);
  if (!shop) {
    throw new AppError(500, "SHOP_NOT_FOUND", "Associated shop was not found");
  }

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      shopId: shop._id.toString(),
    },
    shop: toPublicShop(shop),
  };
}

export async function getCurrentOwner(
  userId: string
): Promise<AuthSessionResult> {
  if (!Types.ObjectId.isValid(userId)) {
    throw new AppError(401, "UNAUTHORIZED", "Invalid user session");
  }

  const user = await User.findById(userId).select("-passwordHash");
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "User no longer exists");
  }

  const shop = await Shop.findById(user.shop);
  if (!shop) {
    throw new AppError(404, "SHOP_NOT_FOUND", "Associated shop was not found");
  }

  return {
    user: {
      id: user._id.toString(),
      email: user.email,
      role: user.role,
      shopId: shop._id.toString(),
    },
    shop: toPublicShop(shop),
  };
}
