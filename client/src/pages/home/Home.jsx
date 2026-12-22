import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { ArrowUpRight, Clock3 } from "lucide-react";
import Newsletter from "../../components/common/Newsletter";
import TopAuthors from "../../components/common/TopAuthors";

const getText = (html = "") =>
  html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

const getReadingTime = (text = "") =>
  Math.max(1, Math.ceil(text.split(/\s+/).filter(Boolean).length / 200));

const formatDate = (date) =>
  date ? new Date(date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" }) : "Recently";

function Home() {
  const [blogs, setBlogs] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const fetchBlogs = async () => {
      try {
        const response = await axios.get(
          `${import.meta.env.VITE_API_URL || "http://localhost:5000"}/api/blogs`
        );
        if (active) setBlogs(response.data.data || []);
      } catch (error) {
        console.error("Unable to load articles:", error);
      } finally {
        if (active) setLoading(false);
      }
    };
    fetchBlogs();
    return () => { active = false; };
  }, []);

  const ranked = useMemo(
    () => [...blogs].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)),
    [blogs]
  );
  const lead = ranked[0];
  const latest = ranked.slice(1, 7);
  const popular = useMemo(
    () => [...blogs].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 3),
    [blogs]
  );

  const articleUrl = (blog) => `/blogs/${blog._id || blog.id}`;

  return (
    <main className="ba-home">
      <div className="ba-shell">
        <div className="ba-edition-line">
          <span>Independent ideas. Thoughtfully collected.</span>
          <span>Vol. 01&nbsp; / &nbsp;The open archive</span>
        </div>

        <section className="ba-intro">
          <div className="ba-intro-kicker"><span className="ba-red-dot" /> A journal for curious minds</div>
          <h1>Ideas worth<br /><em>keeping.</em></h1>
          <div className="ba-intro-bottom">
            <p>Stories, perspectives and useful discoveries from people who have something to say. Read slowly. Think deeply. Keep what matters.</p>
            <Link to="/search" className="ba-text-link">Explore the archive <ArrowUpRight size={17} /></Link>
          </div>
        </section>

        {loading ? (
          <section className="ba-loading" aria-label="Loading articles">
            <div className="ba-loading-art" />
            <div><span /><span /><span /></div>
          </section>
        ) : lead ? (
          <section className="ba-lead-section">
            <div className="ba-section-heading">
              <span><b>01</b> / The lead story</span>
              <span>{formatDate(lead.createdAt)}</span>
            </div>
            <Link to={articleUrl(lead)} className="ba-lead">
              <div className="ba-lead-image">
                {lead.image ? <img src={lead.image} alt={lead.title || "Featured article"} /> : <div className="ba-image-placeholder"><span>BA</span><small>THE OPEN ARCHIVE</small></div>}
                <span className="ba-image-index">FEATURED / 001</span>
              </div>
              <div className="ba-lead-copy">
                <div className="ba-category">{lead.category || "Editor's selection"}</div>
                <h2>{lead.title || "Untitled story"}</h2>
                <p>{getText(lead.content).slice(0, 250)}{getText(lead.content).length > 250 ? "…" : ""}</p>
                <div className="ba-lead-meta">
                  <span>By {lead.author?.name || lead.author || "BioArchive contributor"}</span>
                  <span><Clock3 size={14} /> {getReadingTime(getText(lead.content))} min read</span>
                </div>
                <span className="ba-read-link">Read the story <ArrowUpRight size={18} /></span>
              </div>
            </Link>
          </section>
        ) : (
          <section className="ba-empty">
            <span className="ba-category">A blank page, for now</span>
            <h2>The archive begins with a story.</h2>
            <p>Be the first to add a perspective worth keeping.</p>
            <Link to="/create-blog" className="ba-text-link">Write the first story <ArrowUpRight size={17} /></Link>
          </section>
        )}

        {latest.length > 0 && (
          <section className="ba-latest-section">
            <div className="ba-section-heading">
              <span><b>02</b> / Fresh from the archive</span>
              <Link to="/search">All stories <ArrowUpRight size={15} /></Link>
            </div>
            <div className="ba-story-list">
              {latest.map((blog, index) => {
                const plain = getText(blog.content);
                return (
                  <article className="ba-story-row" key={blog._id || blog.id}>
                    <span className="ba-story-number">{String(index + 2).padStart(2, "0")}</span>
                    <Link to={articleUrl(blog)} className="ba-story-thumb">
                      {blog.image ? <img src={blog.image} alt="" loading="lazy" /> : <span>BA</span>}
                    </Link>
                    <div className="ba-story-copy">
                      <div className="ba-category">{blog.category || "Notes & ideas"} <span>·</span> {formatDate(blog.createdAt)}</div>
                      <h3><Link to={articleUrl(blog)}>{blog.title || "Untitled story"}</Link></h3>
                      <p>{plain.slice(0, 145)}{plain.length > 145 ? "…" : ""}</p>
                      <span className="ba-story-author">{blog.author?.name || blog.author || "BioArchive contributor"}</span>
                    </div>
                    <Link className="ba-story-arrow" to={articleUrl(blog)} aria-label={`Read ${blog.title || "article"}`}><ArrowUpRight size={21} /></Link>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {popular.length > 0 && (
          <section className="ba-popular-section">
            <div className="ba-section-heading"><span><b>03</b> / Most read</span><span>Reader favourites</span></div>
            <div className="ba-popular-grid">
              {popular.map((blog, index) => (
                <Link to={articleUrl(blog)} className="ba-popular-item" key={blog._id || blog.id}>
                  <span className="ba-popular-number">0{index + 1}</span>
                  <div><span className="ba-category">{blog.category || "From the archive"}</span><h3>{blog.title || "Untitled story"}</h3><span className="ba-popular-views">{blog.views || 0} reads <ArrowUpRight size={14} /></span></div>
                </Link>
              ))}
            </div>
          </section>
        )}

        <div className="ba-community"><TopAuthors /></div>
        <div className="ba-newsletter"><Newsletter /></div>
      </div>
    </main>
  );
}

export default Home;
