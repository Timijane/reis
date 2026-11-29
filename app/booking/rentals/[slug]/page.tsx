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
    alternates: {
      canonical: `/booking/rentals/${slug}`,
    },
    description:
      product.description?.trim() ||
      `Explore ${product.name} from REIS Event Services and enquire about availability for your event.`,
  };
}

export default function RentalDetailPage({ params }: PageProps) {
  return <RentalDetailClient params={params} />;
}
