import type { Metadata } from "next";
import RentalDetailClient from "./RentalDetailClient";
import { getProductForMetadata } from "@/lib/seo/product-metadata";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await getProductForMetadata(slug, "rental");

  if (!product) {
    return {
      title: "Rental unavailable | REIS Event Services",
      description:
        "Explore event rental options from REIS Event Services.",
      alternates: {
        canonical: `/booking/rentals/${slug}`,
      },
    };
  }

  return {
    title: `${product.name} | Event Rentals | REIS Event Services`,
    description:
      product.description?.trim() ||
      `Explore ${product.name} from REIS Event Services and enquire about availability for your event.`,
    alternates: {
      canonical: `/booking/rentals/${slug}`,
    },
  };
}

export default async function RentalDetailPage({ params }: PageProps) {
  const { slug } = await params;
  return <RentalDetailClient slug={slug} />;
}
