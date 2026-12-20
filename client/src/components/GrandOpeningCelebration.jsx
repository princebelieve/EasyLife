import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowRight, ArrowUpRight, MapPin, X } from "lucide-react";

const START = new Date("2026-12-20T00:00:00+01:00").getTime();
const END = new Date("2026-12-28T00:00:00+01:00").getTime();
const CARD = "/grand-opening-birthday-card.jpg";
const moments = [
  { src: CARD, alt: "Grand Opening and Birthday Celebration invitation for EASYLIFE WELLNESS HUB", label: "The invitation" },
  { src: "/grand-opening-preparation-1.jpg", alt: "Dr. Comfort Chinaza Nwaka at the EASYLIFE venue during preparations", label: "At the EASYLIFE venue" },
  { src: "/grand-opening-dr-nwaka-birthday.jpg", alt: "Birthday portrait of Dr. Comfort Chinaza Nwaka", label: "Birthday portrait" },
  { src: "/grand-opening-preparation-2.jpg", alt: "Dr. Comfort Chinaza Nwaka getting ready at the EASYLIFE venue", label: "Getting ready" },
  { src: "/grand-opening-preparation-3.jpg", alt: "Dr. Comfort Chinaza Nwaka at the EASYLIFE venue before the grand opening", label: "Before the opening" },
  { src: "/grand-opening-preparation-4.jpg", alt: "Birthday preparation portrait of Dr. Comfort Chinaza Nwaka at the hub", label: "At the hub" },
];

function celebrationIsActive() {
  const now = Date.now();
  return now >= START && now < END;
}

export default function GrandOpeningCelebration() {
  const [active, setActive] = useState(celebrationIsActive);
  const [expanded, setExpanded] = useState(false);
  const [momentIndex, setMomentIndex] = useState(0);
  const [dismissed, setDismissed] = useState(() => sessionStorage.getItem("grandOpeningDismissed") === "true");

  useEffect(() => {
    const timer = window.setInterval(() => setActive(celebrationIsActive()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!active || sessionStorage.getItem("grandOpeningPopupSeen") === "true") return undefined;
    const timer = window.setTimeout(() => {
      setExpanded(true);
      sessionStorage.setItem("grandOpeningPopupSeen", "true");
    }, 1100);
    return () => window.clearTimeout(timer);
  }, [active]);

  useEffect(() => {
    if (!expanded) return undefined;
    const onKeyDown = (event) => { if (event.key === "Escape") setExpanded(false); };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [expanded]);

  if (!active) return null;

  return <>
    <aside className="grand-opening-strip" aria-label="EASYLIFE Grand Opening Week">
      <span className="grand-opening-strip-mark" aria-hidden="true">✦</span>
      <span><strong>Grand Opening Week</strong><span> Honouring our CEO, Dr. Comfort Chinaza Nwaka, and her birthday as EASYLIFE opens its doors</span></span>
      <button type="button" onClick={() => setExpanded(true)}>See the celebration <ArrowUpRight size={16} /></button>
    </aside>
    {!dismissed && <aside className="grand-opening-peek" aria-label="Grand Opening and Birthday Celebration">
      <button className="grand-opening-peek-close" type="button" aria-label="Dismiss celebration card" onClick={() => { sessionStorage.setItem("grandOpeningDismissed", "true"); setDismissed(true); }}><X size={16} /></button>
      <button className="grand-opening-peek-art" type="button" onClick={() => setExpanded(true)} aria-label="Open the Grand Opening and Birthday Celebration card">
        <img src={CARD} alt="Grand Opening and Birthday Celebration invitation for EASYLIFE WELLNESS HUB, December 20 in Benin City" />
      </button>
      <div className="grand-opening-peek-copy"><span>GRAND OPENING WEEK</span><strong>A new chapter for EASYLIFE.</strong><button type="button" onClick={() => setExpanded(true)}>Open celebration card <ArrowUpRight size={15} /></button></div>
    </aside>}
    {expanded && <div className="grand-opening-lightbox" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) setExpanded(false); }}>
      <section className="grand-opening-dialog" role="dialog" aria-modal="true" aria-labelledby="grand-opening-title">
        <button className="grand-opening-dialog-close" type="button" aria-label="Close celebration card" onClick={() => setExpanded(false)}><X size={20} /></button>
        <div className="grand-opening-gallery"><img className="grand-opening-dialog-card" src={moments[momentIndex].src} alt={moments[momentIndex].alt} /><div className="grand-opening-gallery-controls"><button type="button" aria-label="Previous celebration photo" onClick={() => setMomentIndex((current) => (current - 1 + moments.length) % moments.length)}><ArrowLeft size={17} /></button><span>{moments[momentIndex].label} · {momentIndex + 1} of {moments.length}</span><button type="button" aria-label="Next celebration photo" onClick={() => setMomentIndex((current) => (current + 1) % moments.length)}><ArrowRight size={17} /></button></div></div>
        <div className="grand-opening-dialog-copy"><span>DECEMBER 20, 2026 · BENIN CITY</span><h2 id="grand-opening-title">A new chapter begins.</h2><p>We celebrate the opening of EASYLIFE WELLNESS HUB on the birthday of our CEO, Dr. Comfort Chinaza Nwaka. The milestone reflects the vision and leadership she has brought to EASYLIFE. Thank you for celebrating with us.</p><p className="grand-opening-address"><MapPin size={17} /> No. 97 Akpakpava Road, Benin City</p><Link to="/grand-opening-week" onClick={() => setExpanded(false)}>See the celebration moments <ArrowRight size={16} /></Link><Link to="/share-review" onClick={() => setExpanded(false)}>Share your EASYLIFE experience <ArrowRight size={16} /></Link></div>
      </section>
    </div>}
  </>;
}
