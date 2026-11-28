import { NextResponse } from "next/server";
import { FieldValue } from "firebase-admin/firestore";
import { getAdminDb } from "@/lib/firebase-admin";
import { requireAdmin } from "@/lib/admin/server-auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const COLLECTION = "servicePortfolio";
const MAX_IMAGES = 10;
const MIN_IMAGES = 2;
const MAX_TOTAL_BYTES = 15 * 1024 * 1024;
const MAX_DESCRIPTION_CHARACTERS = 20000;
const MAX_DESCRIPTION_WORDS = 2000;
const MAX_PRICE = 10_000_000;

const ALLOWED_FORMATS = new Set(["jpg", "jpeg", "png", "webp"]);

type PortfolioStatus = "draft" | "published";
type PriceMode = "exact" | "range" | "on_request";

type PortfolioImage = {
  url: string;
  publicId: string;
  bytes: number;
  format: string;
  width?: number;
  height?: number;
};

type PortfolioPricing = {
  priceMode: PriceMode;
  priceAmount: number | null;
  priceMin: number | null;
  priceMax: number | null;
  showPrice: boolean;
  currency: "GBP";
};

function countDescriptionWords(value: string): number {
  const trimmed = value.trim();
  return trimmed ? trimmed.split(/\s+/).length : 0;
}

function errorResponse(error: unknown) {
  if (error instanceof Error && error.message === "UNAUTHORIZED") {
    return NextResponse.json(
      { error: "Authentication required." },
      { status: 401 }
    );
  }

  if (error instanceof Error && error.message === "FORBIDDEN") {
    return NextResponse.json(
      { error: "Administrator access required." },
      { status: 403 }
    );
  }

  console.error("Service portfolio API error:", error);

  return NextResponse.json(
    { error: "Unable to process the portfolio request." },
    { status: 500 }
  );
}

function validateImages(value: unknown): PortfolioImage[] | null {
  if (!Array.isArray(value)) return null;
  if (value.length < MIN_IMAGES || value.length > MAX_IMAGES) return null;

  const images: PortfolioImage[] = [];
  let totalBytes = 0;

  for (const item of value) {
    if (!item || typeof item !== "object") return null;

    const image = item as Record<string, unknown>;

    const url =
      typeof image.url === "string" ? image.url.trim() : "";

    const publicId =
      typeof image.publicId === "string" ? image.publicId.trim() : "";

    const format =
      typeof image.format === "string"
        ? image.format.trim().toLowerCase()
        : "";

    const bytes = image.bytes;

    if (!url || !publicId || !ALLOWED_FORMATS.has(format)) {
      return null;
    }

    try {
      const parsed = new URL(url);

      if (
        parsed.protocol !== "https:" ||
        parsed.hostname !== "res.cloudinary.com" ||
        parsed.username ||
        parsed.password
      ) {
        return null;
      }
    } catch {
      return null;
    }

    if (
      typeof bytes !== "number" ||
      !Number.isSafeInteger(bytes) ||
      bytes <= 0 ||
      bytes > MAX_TOTAL_BYTES
    ) {
      return null;
    }

    if (publicId.length > 300) return null;

    totalBytes += bytes;

    if (totalBytes > MAX_TOTAL_BYTES) return null;

    const result: PortfolioImage = {
      url,
      publicId,
      bytes,
      format,
    };

    for (const dimension of ["width", "height"] as const) {
      const number = image[dimension];

      if (
        typeof number === "number" &&
        Number.isSafeInteger(number) &&
        number > 0 &&
        number <= 30000
      ) {
        result[dimension] = number;
      }
    }

    images.push(result);
  }

  return images;
}

function validateText(
  value: unknown,
  maximum: number,
  required = false
): string | null {
  if (typeof value !== "string") return null;

  const text = value.trim();

  if ((required && !text) || text.length > maximum) {
    return null;
  }

  return text;
}

function isValidPrice(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= MAX_PRICE
  );
}

function validatePricing(
  value: Record<string, unknown>
): PortfolioPricing | null {
  const priceMode = value.priceMode;
  const showPrice = value.showPrice;

  if (
    priceMode !== "exact" &&
    priceMode !== "range" &&
    priceMode !== "on_request"
  ) {
    return null;
  }

  if (typeof showPrice !== "boolean") {
    return null;
  }

  if (priceMode === "on_request") {
    return {
      priceMode,
      priceAmount: null,
      priceMin: null,
      priceMax: null,
      showPrice,
      currency: "GBP",
    };
  }

  if (priceMode === "exact") {
    if (!isValidPrice(value.priceAmount)) {
      return null;
    }

    return {
      priceMode,
      priceAmount: value.priceAmount,
      priceMin: null,
      priceMax: null,
      showPrice,
      currency: "GBP",
    };
  }

  if (
    !isValidPrice(value.priceMin) ||
    !isValidPrice(value.priceMax) ||
    value.priceMax < value.priceMin
  ) {
    return null;
  }

  return {
    priceMode,
    priceAmount: null,
    priceMin: value.priceMin,
    priceMax: value.priceMax,
    showPrice,
    currency: "GBP",
  };
}

function getExistingPricing(
  data: Record<string, any>
): PortfolioPricing {
  return {
    priceMode: data.priceMode ?? "on_request",
    priceAmount: data.priceAmount ?? null,
    priceMin: data.priceMin ?? null,
    priceMax: data.priceMax ?? null,
    showPrice: data.showPrice === true,
    currency: "GBP",
  };
}

function serializeDocument(
  id: string,
  data: Record<string, any>
) {
  return {
    id,
    title: data.title ?? "",
    description: data.description ?? "",
    category: data.category ?? "",
    images: Array.isArray(data.images) ? data.images : [],
    status: data.status ?? "draft",

    ...getExistingPricing(data),

    createdAt:
      data.createdAt?.toDate?.()?.toISOString?.() ?? null,

    updatedAt:
      data.updatedAt?.toDate?.()?.toISOString?.() ?? null,

    publishedAt:
      data.publishedAt?.toDate?.()?.toISOString?.() ?? null,
  };
}

export async function GET(request: Request) {
  try {
    await requireAdmin(request);

    const snapshot = await getAdminDb()
      .collection(COLLECTION)
      .orderBy("updatedAt", "desc")
      .limit(200)
      .get();

    const projects = snapshot.docs.map((document) =>
      serializeDocument(document.id, document.data())
    );

    return NextResponse.json({ projects });
  } catch (error) {
    return errorResponse(error);
  }
}

export async function POST(request: Request) {
  try {
    const admin = await requireAdmin(request);
    const body = await request.json();

    const title = validateText(body.title, 120, true);

    const description = validateText(
      body.description,
      MAX_DESCRIPTION_CHARACTERS,
      true
    );

    const category = validateText(body.category, 100, true);
    const images = validateImages(body.images);

    if (
      !title ||
      !description ||
      !category ||
      !images ||
      countDescriptionWords(description) > MAX_DESCRIPTION_WORDS
    ) {
      return NextResponse.json(
        {
          error:
            "Provide a title, a description of no more than 2,000 words, a category and 2–10 valid images. The combined image size must not exceed 15 MB.",
        },
        { status: 400 }
      );
    }

    const status: PortfolioStatus =
      body.status === "published" ? "published" : "draft";

    // Backward-compatible defaults for the existing admin form.
    const pricing = validatePricing({
      priceMode: body.priceMode ?? "on_request",
      priceAmount: body.priceAmount ?? null,
      priceMin: body.priceMin ?? null,
      priceMax: body.priceMax ?? null,
      showPrice: body.showPrice ?? false,
    });

    if (!pricing) {
      return NextResponse.json(
        {
          error:
            "Invalid pricing information. Provide a valid price or price range.",
        },
        { status: 400 }
      );
    }

    const now = FieldValue.serverTimestamp();

    const record = {
      title,
      description,
      category,
      images,
      status,

      ...pricing,

      createdBy: admin.uid,
      createdAt: now,
      updatedAt: now,
      publishedAt: status === "published" ? now : null,
    };

    const reference = await getAdminDb()
      .collection(COLLECTION)
      .add(record);

    return NextResponse.json(
      {
        success: true,
        project: {
          id: reference.id,
          title,
          description,
          category,
          images,
          status,
          ...pricing,
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    return errorResponse(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await requireAdmin(request);

    const body = await request.json();

    const id =
      typeof body.id === "string" ? body.id.trim() : "";

    if (!id || id.length > 150 || id.includes("/")) {
      return NextResponse.json(
        { error: "A valid project ID is required." },
        { status: 400 }
      );
    }

    const reference = getAdminDb()
      .collection(COLLECTION)
      .doc(id);

    const existing = await reference.get();

    if (!existing.exists) {
      return NextResponse.json(
        { error: "Portfolio project not found." },
        { status: 404 }
      );
    }

    const existingData = existing.data() ?? {};

    const updates: Record<string, unknown> = {
      updatedAt: FieldValue.serverTimestamp(),
    };

    if ("title" in body) {
      const title = validateText(body.title, 120, true);

      if (!title) {
        return NextResponse.json(
          {
            error:
              "A valid title is required (maximum 120 characters).",
          },
          { status: 400 }
        );
      }

      updates.title = title;
    }

    if ("description" in body) {
      const description = validateText(
        body.description,
        MAX_DESCRIPTION_CHARACTERS,
        true
      );

      if (
        !description ||
        countDescriptionWords(description) > MAX_DESCRIPTION_WORDS
      ) {
        return NextResponse.json(
          {
            error: !description
              ? "A valid description is required."
              : "The description cannot exceed 2,000 words.",
          },
          { status: 400 }
        );
      }

      updates.description = description;
    }

    if ("category" in body) {
      const category = validateText(body.category, 100, true);

      if (!category) {
        return NextResponse.json(
          { error: "A valid category is required." },
          { status: 400 }
        );
      }

      updates.category = category;
    }

    if ("images" in body) {
      const images = validateImages(body.images);

      if (!images) {
        return NextResponse.json(
          {
            error:
              "Provide 2–10 valid images with a combined size no greater than 15 MB.",
          },
          { status: 400 }
        );
      }

      updates.images = images;
    }

    if ("status" in body) {
      if (
        body.status !== "draft" &&
        body.status !== "published"
      ) {
        return NextResponse.json(
          { error: "Status must be draft or published." },
          { status: 400 }
        );
      }

      updates.status = body.status;

      updates.publishedAt =
        body.status === "published"
          ? FieldValue.serverTimestamp()
          : null;
    }

    // Merge incoming pricing fields with existing Firestore values.
    // This allows partial updates without accidentally resetting pricing.
    const pricingInput = {
      priceMode:
        "priceMode" in body
          ? body.priceMode
          : existingData.priceMode ?? "on_request",

      priceAmount:
        "priceAmount" in body
          ? body.priceAmount
          : existingData.priceAmount ?? null,

      priceMin:
        "priceMin" in body
          ? body.priceMin
          : existingData.priceMin ?? null,

      priceMax:
        "priceMax" in body
          ? body.priceMax
          : existingData.priceMax ?? null,

      showPrice:
        "showPrice" in body
          ? body.showPrice
          : existingData.showPrice ?? false,
    };

    const pricing = validatePricing(pricingInput);

    if (!pricing) {
      return NextResponse.json(
        {
          error:
            "Invalid pricing information. Exact prices and range values must be positive amounts, and the maximum must not be less than the minimum.",
        },
        { status: 400 }
      );
    }

    // Persist normalized pricing values.
    Object.assign(updates, pricing);

    await reference.update(updates);

    return NextResponse.json({
      success: true,
      message: "Portfolio project updated successfully.",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    return errorResponse(error);
  }
}

export async function DELETE(request: Request) {
  try {
    await requireAdmin(request);

    const body = await request.json();

    const id =
      typeof body.id === "string" ? body.id.trim() : "";

    if (!id || id.length > 150 || id.includes("/")) {
      return NextResponse.json(
        { error: "A valid project ID is required." },
        { status: 400 }
      );
    }

    const reference = getAdminDb()
      .collection(COLLECTION)
      .doc(id);

    const existing = await reference.get();

    if (!existing.exists) {
      return NextResponse.json(
        { error: "Portfolio project not found." },
        { status: 404 }
      );
    }

    await reference.delete();

    return NextResponse.json({
      success: true,
      message: "Portfolio project deleted.",
    });
  } catch (error) {
    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    return errorResponse(error);
  }
}
