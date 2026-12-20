import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Navbar from "../components/Navbar";
import Footer from "../components/Footer";
import { getTestimonials } from "../services/api";
import relativeDateTime from "../utils/relativeDateTime";
import { setMetaTags } from "../utils/metaTags";
import useScrollReveal from "../hooks/useScrollReveal";
import PostShareButton from "../components/PostShareButton";
import { getVideoEmbedUrl } from "../utils/videoEmbed";

export default function Testimonials() {
  const [testimonials, setTestimonials] = useState([]);
  useScrollReveal();

  useEffect(() => {
    setMetaTags({
      title: "EASYLIFE Testimonials | Real Wellness Journeys",
      description: "Hear from the EASYLIFE community and share your experience with EASYLIFE WELLNESS HUB.",
      url: `${window.location.origin}/testimonials`,
    });
    getTestimonials().then((data) => setTestimonials(Array.isArray(data) ? data.map((item) => ({ ...item, videoFile: item.videoFile || item.video || "", audioFile: item.audioFile || item.audio || "" })) : [])).catch(() => setTestimonials([]));
  }, []);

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
        <section className="community-review-card" aria-labelledby="share-review-title"><div><span className="eyebrow">YOUR VOICE MATTERS</span><h2 id="share-review-title">Have an EASYLIFE story to share?</h2><p>Tell us about your experience with EASYLIFE WELLNESS HUB. The team reviews submissions before they appear on the site.</p><Link className="easy-btn easy-btn-primary" to="/share-review">Write a review</Link></div></section>
      </div></section>
    </main>
    <Footer />
  </>;
}
