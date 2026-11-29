import type { Metadata } from "next";
import TentDetailClient from "./TentDetailClient";
import { getProductForMetadata } from "@/lib/seo/product-metadata";

type PageProps = {
  params: Promise<{ slug: string }>;
};

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { slug } = await params;

  const product = await getProductForMetadata(slug, "tent");

  if (!product) {
    return {
      title: "Tent unavailable | REIS Event Services",
      description:
        "Explore marquee and tent hire options from REIS Event Services.",
      alternates: {
        canonical: `/booking/tents/${slug}`,
      },
    };
  }

  return {
    title: `${product.name} | Marquee & Tent Hire | REIS Event Services`,
    alternates: {
      canonical: `/booking/tents/${slug}`,
    },
    description:
      product.description?.trim() ||
      `Explore ${product.name} marquee and tent hire from REIS Event Services.`,
  };
}

export default function TentDetailPage({ params }: PageProps) {
  return <TentDetailClient params={params} />;
}
