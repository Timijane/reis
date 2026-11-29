import { getAdminDb } from "@/lib/firebase-admin";
import type { Product, ProductType } from "@/types/booking";

function normalize(value: string) {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export async function getProductForMetadata(
  slug: string,
  expectedType: ProductType
): Promise<Product | null> {
  try {
    const value = slug.trim().toLowerCase();

    if (!value) return null;

    const products = getAdminDb().collection("products");

    // Support direct Firestore document IDs.
    const direct = await products.doc(slug).get();

    if (direct.exists) {
      const product = {
        ...(direct.data() as Omit<Product, "id">),
        id: direct.id,
      };

      return product.active && product.type === expectedType
        ? product
        : null;
    }

    // Prefer the exact stored slug.
    const exact = await products
      .where("slug", "==", slug)
      .limit(1)
      .get();

    if (!exact.empty) {
      const document = exact.docs[0];
      const product = {
        ...(document.data() as Omit<Product, "id">),
        id: document.id,
      };

      return product.active && product.type === expectedType
        ? product
        : null;
    }

    // Preserve support for older products with inconsistent slugs.
    const allProducts = await products.get();

    const match = allProducts.docs.find((document) => {
      const data = document.data();

      return (
        document.id === slug ||
        normalize(String(data.slug || "")) === normalize(value) ||
        normalize(String(data.name || "")) === normalize(value)
      );
    });

    if (!match) return null;

    const product = {
      ...(match.data() as Omit<Product, "id">),
      id: match.id,
    };

    return product.active && product.type === expectedType
      ? product
      : null;
  } catch (error) {
    console.error("[REIS SEO] Product metadata lookup failed:", error);
    return null;
  }
}
