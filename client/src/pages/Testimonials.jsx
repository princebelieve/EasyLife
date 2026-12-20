import { useEffect, useState } from "react";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { getTestimonials, submitPublicReview } from "../services/api";
import relativeDateTime from "../utils/relativeDateTime";
import { setMetaTags } from "../utils/metaTags";
import useScrollReveal from "../hooks/useScrollReveal";
import PostShareButton from "../components/PostShareButton";
import { getVideoEmbedUrl } from "../utils/videoEmbed";

export default function Testimonials() {
  const [testimonials, setTestimonials] = useState([]);
  const [name, setName] = useState("");
  const [testimony, setTestimony] = useState("");
  const [website, setWebsite] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [reviewMessage, setReviewMessage] = useState("");
  const [reviewError, setReviewError] = useState(false);
  useScrollReveal();

  useEffect(() => {
    setMetaTags({
      title: "EASYLIFE Testimonials | Real Wellness Journeys",
      description: "Hear from the EASYLIFE community and share your experience with EASYLIFE WELLNESS HUB.",
      url: `${window.location.origin}/testimonials`,
    });
    getTestimonials().then((data) => setTestimonials(Array.isArray(data) ? data.map((item) => ({ ...item, videoFile: item.videoFile || item.video || "", audioFile: item.audioFile || item.audio || "" })) : [])).catch(() => setTestimonials([]));
  }, []);

  async function submitReview(event) {
    event.preventDefault();
    setSubmitting(true);
    setReviewMessage("");
    setReviewError(false);
    try {
      const result = await submitPublicReview({ name, testimony, website });
      setReviewMessage(result.message || "Thank you. Your review was sent for approval.");
      setName("");
      setTestimony("");
      setWebsite("");
    } catch (error) {
      setReviewError(true);
      setReviewMessage(error.message || "We couldn’t submit your review. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return <>
    <Navbar />
    <main className="testimonials-page">
      <section className="testimonials-hero reveal"><div className="container"><span className="eyebrow">REAL PEOPLE. REAL EXPERIENCES.</span><h1>Stories from the EASYLIFE community.</h1><p>Explore wellness journeys, personal growth, and community experiences shared by people connected to EASYLIFE WELLNESS HUB.</p></div></section>
      <section className="section"><div className="container">
        <div className="testimonials-grid">{testimonials.map((item) => {
          const embedUrl = getVideoEmbedUrl(item.videoUrl);
          const isVideoStory = Boolean(item.videoFile || embedUrl);
          return <article className={`testimonial-card content-card${isVideoStory ? " video-story-card" : ""}`} key={item._id}>
            {(item.videoFile || item.audioFile || embedUrl || item.image) && <div className="testimonial-media">{item.videoFile ? <video controls preload={item.image ? "none" : "metadata"} poster={item.image || undefined} src={item.videoFile} /> : item.audioFile ? <audio controls preload="metadata" src={item.audioFile} /> : embedUrl ? <iframe title={`${item.name} testimonial video`} src={embedUrl} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen /> : <img src={item.image} alt={item.name} />}</div>}
            <div className="testimonial-body">{item.createdAt && <small className="testimonial-date">Uploaded {relativeDateTime(item.createdAt)}</small>}{item.updatedAt && item.updatedAt !== item.createdAt && <small className="testimonial-date">Updated {relativeDateTime(item.updatedAt)}</small>}{isVideoStory && item.title && <h2 className="video-story-title">{item.title}</h2>}<p className="testimonial-quote">“{item.testimony}”</p><h2>{item.name}</h2>{item.role && <span>{item.role}</span>}<PostShareButton title={item.title || item.name} text={item.testimony} url={`${window.location.origin}/testimonials#${item._id}`} /></div>
          </article>;
        })}</div>
        {!testimonials.length && <div className="empty-state"><h2>Stories are being prepared.</h2><p>Be among the first to share an EASYLIFE experience.</p></div>}
        <section className="community-review-card" id="share-review" aria-labelledby="share-review-title"><div><span className="eyebrow">GRAND OPENING WEEK</span><h2 id="share-review-title">Celebrate this new chapter with us.</h2><p>Have you visited EASYLIFE or taken part in the community? Share your experience. Reviews are checked by the EASYLIFE team before they appear here.</p></div>
          <form className="community-review-form" onSubmit={submitReview}>
            <label>Your name<input required minLength="2" maxLength="80" autoComplete="name" value={name} onChange={(event) => setName(event.target.value)} /></label>
            <label>Your review<textarea required minLength="10" maxLength="1200" rows="4" value={testimony} onChange={(event) => setTestimony(event.target.value)} placeholder="Tell us about your experience with EASYLIFE…" /></label>
            <label className="community-review-honeypot" aria-hidden="true">Leave this field blank<input tabIndex="-1" autoComplete="off" value={website} onChange={(event) => setWebsite(event.target.value)} /></label>
            <button className="easy-btn easy-btn-primary" disabled={submitting}>{submitting ? "Sending…" : "Share your review"}</button>
            {reviewMessage && <p className={`community-review-message${reviewError ? " is-error" : ""}`} role="status">{reviewMessage}</p>}
          </form>
        </section>
      </div></section>
    </main>
    <Footer />
  </>;
}
