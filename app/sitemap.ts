import type { MetadataRoute } from "next";
import { getAdminDb } from "@/lib/firebase-admin";
import { getSiteUrl } from "@/lib/site-url";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getDate(value: unknown): Date | undefined {
  try {
    let date: Date | null = null;

    if (value instanceof Date) {
      date = value;
    } else if (
      typeof value === "string" ||
      typeof value === "number"
    ) {
      date = new Date(value);
    } else if (
      value &&
      typeof value === "object" &&
      "toDate" in value &&
      typeof (value as { toDate?: unknown }).toDate === "function"
    ) {
      date = (value as { toDate: () => Date }).toDate();
    }

    return date && Number.isFinite(date.getTime())
      ? date
      : undefined;
  } catch {
    return undefined;
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = getSiteUrl();

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: siteUrl,
      changeFrequency: "weekly",
      priority: 1,
    },
    {
      url: `${siteUrl}/shop`,
      changeFrequency: "weekly",
      priority: 0.9,
    },
    {
      url: `${siteUrl}/booking/rentals`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/booking/tents`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${siteUrl}/booking/styling`,
      changeFrequency: "weekly",
      priority: 0.8,
    },
  ];

  try {
    const snapshot = await getAdminDb()
      .collection("products")
      .where("active", "==", true)
      .get();

    const productPages = snapshot.docs.flatMap((document) => {
      const data = document.data();

      if (data.active !== true) {
        return [];
      }

      let pathname: string;

      if (data.type === "rental") {
        pathname = "/booking/rentals";
      } else if (data.type === "tent") {
        pathname = "/booking/tents";
      } else {
        return [];
      }

      const lastModified = getDate(data.updatedAt);

      return [
        {
          url: `${siteUrl}${pathname}/${encodeURIComponent(document.id)}`,
          ...(lastModified ? { lastModified } : {}),
          changeFrequency: "monthly" as const,
          priority: 0.65,
        },
      ];
    });

    return [...staticPages, ...productPages];
  } catch (error) {
    console.error(
      "[REIS sitemap] Failed to load active products:",
      error
    );

    return staticPages;
  }
}
