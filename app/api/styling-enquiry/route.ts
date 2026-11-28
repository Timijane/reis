import { NextResponse } from "next/server";
import { getAdminDb } from "@/lib/firebase-admin";
import { FieldValue } from "firebase-admin/firestore";
import { verifyCustomerToken } from "@/lib/customer/server-auth";

export const runtime = "nodejs";

const MAX_IMAGES = 8;
const MAX_PRICE = 10_000_000;

function clean(value: unknown, max = 2000): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function validImages(value: unknown): value is string[] {
  return (
    Array.isArray(value) &&
    value.length <= MAX_IMAGES &&
    value.every((url) => {
      if (typeof url !== "string" || url.length > 2000) {
        return false;
      }

      try {
        const parsed = new URL(url);

        return (
          parsed.protocol === "https:" &&
          parsed.hostname === "res.cloudinary.com" &&
          !parsed.username &&
          !parsed.password
        );
      } catch {
        return false;
      }
    })
  );
}

function isValidPrice(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value) &&
    value > 0 &&
    value <= MAX_PRICE
  );
}

function isPublicCloudinaryImage(value: unknown): boolean {
  if (typeof value !== "string" || value.length > 2000) {
    return false;
  }

  try {
    const parsed = new URL(value);

    return (
      parsed.protocol === "https:" &&
      parsed.hostname === "res.cloudinary.com" &&
      parsed.pathname.includes("/image/upload/") &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}

type PortfolioSnapshot = {
  enquirySource: "general" | "portfolio";
  portfolioProjectId: string | null;
  portfolioProjectTitle: string | null;
  portfolioPriceVisible: boolean;
  portfolioPriceMode: "exact" | "range" | "on_request" | null;
  portfolioCurrency: "GBP" | null;
  portfolioPriceAmount: number | null;
  portfolioPriceMin: number | null;
  portfolioPriceMax: number | null;
};

async function getPortfolioSnapshot(
  projectId: unknown
): Promise<PortfolioSnapshot | null> {
  const emptySnapshot: PortfolioSnapshot = {
    enquirySource: "general",
    portfolioProjectId: null,
    portfolioProjectTitle: null,
    portfolioPriceVisible: false,
    portfolioPriceMode: null,
    portfolioCurrency: null,
    portfolioPriceAmount: null,
    portfolioPriceMin: null,
    portfolioPriceMax: null,
  };

  if (projectId === null || projectId === undefined) {
    return emptySnapshot;
  }

  if (
    typeof projectId !== "string" ||
    !projectId.trim() ||
    projectId.length > 150 ||
    projectId.includes("/")
  ) {
    return null;
  }

  const id = projectId.trim();

  const projectReference = getAdminDb()
    .collection("servicePortfolio")
    .doc(id);

  const projectDocument = await projectReference.get();

  if (!projectDocument.exists) {
    return null;
  }

  const project = projectDocument.data();

  if (!project || project.status !== "published") {
    return null;
  }

  const title = clean(project.title, 120);

  if (
    !title ||
    typeof project.description !== "string" ||
    !project.description.trim()
  ) {
    return null;
  }

  const images = Array.isArray(project.images)
    ? project.images.filter(
        (image: unknown) =>
          image !== null &&
          typeof image === "object" &&
          isPublicCloudinaryImage(
            (image as Record<string, unknown>).url
          )
      )
    : [];

  if (images.length < 2) {
    return null;
  }

  if (project.showPrice !== true) {
    return {
      ...emptySnapshot,
      enquirySource: "portfolio",
      portfolioProjectId: id,
      portfolioProjectTitle: title,
    };
  }

  if (project.priceMode === "on_request") {
    return {
      ...emptySnapshot,
      enquirySource: "portfolio",
      portfolioProjectId: id,
      portfolioProjectTitle: title,
      portfolioPriceVisible: true,
      portfolioPriceMode: "on_request",
      portfolioCurrency: "GBP",
    };
  }

  if (
    project.priceMode === "exact" &&
    isValidPrice(project.priceAmount)
  ) {
    return {
      ...emptySnapshot,
      enquirySource: "portfolio",
      portfolioProjectId: id,
      portfolioProjectTitle: title,
      portfolioPriceVisible: true,
      portfolioPriceMode: "exact",
      portfolioCurrency: "GBP",
      portfolioPriceAmount: project.priceAmount,
    };
  }

  if (
    project.priceMode === "range" &&
    isValidPrice(project.priceMin) &&
    isValidPrice(project.priceMax) &&
    project.priceMax >= project.priceMin
  ) {
    return {
      ...emptySnapshot,
      enquirySource: "portfolio",
      portfolioProjectId: id,
      portfolioProjectTitle: title,
      portfolioPriceVisible: true,
      portfolioPriceMode: "range",
      portfolioCurrency: "GBP",
      portfolioPriceMin: project.priceMin,
      portfolioPriceMax: project.priceMax,
    };
  }

  return {
    ...emptySnapshot,
    enquirySource: "portfolio",
    portfolioProjectId: id,
    portfolioProjectTitle: title,
  };
}

export async function POST(request: Request) {
  const identity = await verifyCustomerToken(request);

  if (!identity?.uid || !identity.email) {
    return NextResponse.json(
      { error: "Please sign in to submit an enquiry." },
      { status: 401 }
    );
  }

  try {
    const body = await request.json();

    const name = clean(body.name, 120);
    const submittedEmail = clean(body.email, 254).toLowerCase();
    const email = identity.email.trim().toLowerCase();
    const phone = clean(body.phone, 40);
    const eventDate = clean(body.eventDate, 20);
    const eventType = clean(body.eventType, 80);
    const venue = clean(body.venue, 200);
    const description = clean(body.description, 5000);

    if (
      !name ||
      !submittedEmail ||
      !phone ||
      !eventDate ||
      !venue ||
      !description
    ) {
      return NextResponse.json(
        { error: "Please complete all required fields." },
        { status: 400 }
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submittedEmail)) {
      return NextResponse.json(
        { error: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    if (submittedEmail !== email) {
      return NextResponse.json(
        {
          error:
            "Your submitted email must match your signed-in account.",
        },
        { status: 403 }
      );
    }

    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(eventDate) ||
      Number.isNaN(Date.parse(`${eventDate}T00:00:00Z`))
    ) {
      return NextResponse.json(
        { error: "Please provide a valid event date." },
        { status: 400 }
      );
    }

    const venuePhotos = body.venuePhotos ?? [];
    const inspirationImages = body.inspirationImages ?? [];

    if (
      !validImages(venuePhotos) ||
      !validImages(inspirationImages) ||
      venuePhotos.length + inspirationImages.length > MAX_IMAGES
    ) {
      return NextResponse.json(
        { error: "Please upload valid images only. Maximum 8 images allowed." },
        { status: 400 }
      );
    }

    const portfolio = await getPortfolioSnapshot(
      body.portfolioProjectId
    );

    if (!portfolio) {
      return NextResponse.json(
        {
          error:
            "The selected portfolio project is no longer available. Please select another project or submit a general enquiry.",
        },
        { status: 400 }
      );
    }

    const dimensions = {
      length: clean(body.length, 30),
      width: clean(body.width, 30),
      height: clean(body.height, 30),
    };

    const reference = `STY-${Date.now().toString(36).toUpperCase()}`;

    const record = {
      reference,

      customerUid: identity.uid,
      customerEmailNormalized: email,

      name,
      email,
      phone,

      eventDate,
      eventType: eventType || "Other",
      venue,
      description,

      venuePhotos,
      inspirationImages,
      dimensions,

      ...portfolio,

      status: "new",
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    };

    await getAdminDb()
      .collection("stylingEnquiries")
      .add(record);

    return NextResponse.json(
      {
        success: true,
        reference,
        message: "Your styling enquiry has been submitted successfully.",
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Styling enquiry submission failed:", error);

    if (error instanceof SyntaxError) {
      return NextResponse.json(
        { error: "Invalid request body." },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        error: "We could not submit your enquiry. Please try again.",
      },
      { status: 500 }
    );
  }
}
