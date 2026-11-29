import type { Metadata } from 'next';
import CustomerGate from '@/components/customer/CustomerGate';
import Link from 'next/link';

export const metadata: Metadata = {
  alternates: {
    canonical: "/booking",
  },
  title: "Book Event Rentals & Styling | REIS Event Services",
  description:
    "Book event rentals, marquee and tent hire, or professional event styling with REIS Event Services. Choose the service that suits your celebration.",
};





export default function Booking(){return <CustomerGate><main className="section"><div className="wrap"><div className="eyebrow">BOOKING</div><h1>How can REIS help?</h1><p className="lead">Choose the path that matches what you need. All rental paths eventually use the same cart and checkout.</p><div className="grid grid3" style={{marginTop:35}}><Link className="card" href="/booking/rentals"><h2>Rent products</h2><p className="muted">Physical rental items with quantity, date, promotion and cart pricing.</p><span className="btn">Shop rentals</span></Link><Link className="card" href="/booking/tents"><h2>Rent a tent / marquee</h2><p className="muted">Choose a tent, size and date, then provide site photos and measurements.</p><span className="btn">Choose a tent</span></Link><Link className="card" href="/booking/styling"><h2>Book event styling</h2><p className="muted">Submit a design request with your event brief and venue photos.</p><span className="btn">Request styling</span></Link></div></div></main></CustomerGate>}
