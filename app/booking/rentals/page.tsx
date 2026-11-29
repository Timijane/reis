import Link from 'next/link';
import ProductCard from '@/components/ProductCard';
import { getActiveRentals } from '@/lib/cms/rentals';
import type { Metadata } from 'next';

export const metadata: Metadata = {
  alternates: {
    canonical: "/booking/rentals",
  },
  title: "Event Rental Collection | REIS Event Services",
  description:
    "Browse event rental items from REIS Event Services. Find the furniture, equipment and accessories you need for your occasion.",
};

export const dynamic = 'force-dynamic';

export default async function RentalsPage() {
  const rentals = await getActiveRentals();

  return (
    <main className="container">
      <header style={{ padding: '48px 0 28px' }}>
        <div className="eyebrow">REIS EVENT</div>
        <h1>Event Rentals</h1>
        <p className="muted">
          Browse our event rental collection and choose what you need for your
          occasion.
        </p>

        <div style={{ marginTop: 20 }}>
          <Link className="btn" href="/booking">
            Back to Booking
          </Link>
        </div>
      </header>

      {rentals.length === 0 ? (
        <section style={{ padding: '40px 0' }}>
          <p className="muted">
            No rental items are currently available.
          </p>
        </section>
      ) : (
        <section
          className="grid reis-product-grid"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: 16,
            paddingBottom: 60,
          }}
        >
          {rentals.map((rental) => (
            <ProductCard key={rental.id} p={rental} />
          ))}
        </section>
      )}
    </main>
  );
}
