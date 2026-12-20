import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { Link } from "react-router-dom";
import { ArrowRight, MapPin } from "lucide-react";
import { setMetaTags } from "../utils/metaTags";
import { useEffect } from "react";

const moments = [
  { src: "/grand-opening-birthday-card.jpg", alt: "Invitation for the EASYLIFE WELLNESS HUB Grand Opening and Birthday Celebration", caption: "The Grand Opening and Birthday Celebration invitation" },
  { src: "/grand-opening-preparation-1.jpg", alt: "Dr. Comfort Chinaza Nwaka at the EASYLIFE venue during preparations", caption: "Getting ready at the EASYLIFE venue" },
  { src: "/grand-opening-dr-nwaka-birthday.jpg", alt: "Birthday portrait of Dr. Comfort Chinaza Nwaka", caption: "Birthday portrait of our CEO" },
  { src: "/grand-opening-preparation-2.jpg", alt: "Dr. Comfort Chinaza Nwaka preparing at the EASYLIFE venue", caption: "A moment from the preparations" },
  { src: "/grand-opening-preparation-3.jpg", alt: "Dr. Comfort Chinaza Nwaka at the EASYLIFE venue before the opening", caption: "At the venue before the opening" },
  { src: "/grand-opening-preparation-4.jpg", alt: "Birthday preparation portrait of Dr. Comfort Chinaza Nwaka at the hub", caption: "Another moment from the preparations" },
];

export default function GrandOpeningWeek() {
  useEffect(() => {
    setMetaTags({
      title: "Grand Opening & Birthday Celebration | EASYLIFE WELLNESS HUB",
      description: "Celebrate the opening of EASYLIFE WELLNESS HUB on the birthday of our CEO, Dr. Comfort Chinaza Nwaka.",
      url: `${window.location.origin}/grand-opening-week`,
    });
  }, []);

  return <>
    <Navbar />
    <main className="grand-opening-week-page">
      <section className="grand-opening-week-hero"><div className="container"><span className="easy-eyebrow">GRAND OPENING &amp; BIRTHDAY CELEBRATION</span><h1>A new chapter for EASYLIFE.</h1><p>On December 20, EASYLIFE WELLNESS HUB marks its grand opening on the birthday of our CEO, Dr. Comfort Chinaza Nwaka. We give thanks to God for this milestone and celebrate the vision and leadership behind it.</p><p>To our team, customers, family, and friends: thank you for helping make this day meaningful. We’re glad to share these moments with you.</p><p className="grand-opening-address"><MapPin size={18} /> No. 97 Akpakpava Road, Benin City</p></div></section>
      <section className="section"><div className="container"><div className="grand-opening-week-gallery-heading"><div><span className="easy-eyebrow">THE INVITATION &amp; PREPARATIONS</span><h2>Moments around the celebration.</h2></div><Link className="easy-btn easy-btn-primary" to="/share-review">Share your experience <ArrowRight size={17} /></Link></div><div className="grand-opening-week-gallery">{moments.map((moment, index) => <figure className={index === 0 ? "grand-opening-week-invitation" : ""} key={moment.src}><img src={moment.src} alt={moment.alt} loading={index > 1 ? "lazy" : "eager"} /><figcaption>{moment.caption}</figcaption></figure>)}</div></div></section>
    </main>
    <Footer />
  </>;
}
