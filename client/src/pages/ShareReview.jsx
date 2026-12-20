import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { submitPublicReview } from "../services/api";
import { setMetaTags } from "../utils/metaTags";

export default function ShareReview() {
  const [name, setName] = useState("");
  const [testimony, setTestimony] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setMetaTags({
      title: "Share Your EASYLIFE Experience",
      description: "Share your experience with EASYLIFE WELLNESS HUB and the community.",
      url: `${window.location.origin}/share-review`,
    });
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setSubmitting(true);
    setMessage("");
    setHasError(false);
    try {
      const result = await submitPublicReview({ name, testimony, website });
      setMessage(result.message || "Thank you. Your review was sent for approval.");
      setName("");
      setTestimony("");
      setWebsite("");
    } catch (error) {
      setHasError(true);
      setMessage(error.message || "We couldn’t submit your review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return <>
    <Navbar />
    <main className="share-review-page">
      <section className="share-review-hero"><div className="container"><span className="easy-eyebrow">EASYLIFE COMMUNITY</span><h1>Share your experience.</h1><p>Have you visited EASYLIFE WELLNESS HUB, worked with our team, or taken part in our community? We’d be glad to hear your story.</p></div></section>
      <section className="section"><div className="container"><div className="community-review-card share-review-card"><div><span className="eyebrow">YOUR REVIEW</span><h2>What has EASYLIFE meant to you?</h2><p>Your review is sent to the EASYLIFE team for approval before it appears on the site. You don’t need an account to share.</p><Link className="easy-text-link" to="/testimonials">Read community stories</Link></div>
        <form className="community-review-form" onSubmit={handleSubmit}>
          <label>Your name<input required minLength="2" maxLength="80" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
          <label>Your review<textarea required minLength="10" maxLength="1200" rows="6" value={testimony} onChange={(event) => setTestimony(event.target.value)} placeholder="Tell us about your experience with EASYLIFE…" /></label>
          <label className="community-review-honeypot" aria-hidden="true">Leave this field blank<input tabIndex="-1" autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></label>
          <button className="easy-btn easy-btn-primary" disabled={submitting}>{submitting ? "Sending…" : "Submit your review"}</button>
          {message && <p className={`community-review-message${hasError ? " is-error" : ""}`} role="status">{message}</p>}
        </form>
      </div></div></section>
    </main>
    <Footer />
  </>;
}
