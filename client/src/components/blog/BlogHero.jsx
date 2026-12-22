import { Clock3, Heart, Eye } from "lucide-react";

function BlogHero({ blog }) {
  if (!blog) return null;
  const author = blog.author?.name || blog.author || "Unknown Author";
  const plainText = blog.content?.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim() || "";
  const readingTime = Math.max(1, Math.ceil(plainText.split(" ").filter(Boolean).length / 200));
  const publishedDate = blog.createdAt
    ? new Date(blog.createdAt).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric" })
    : "Recently published";

  return (
    <header className="ba-article-header">
      <div className="ba-article-kicker"><span>{blog.category || "Journal"}</span><i /> <span>Essay / {readingTime} min read</span></div>
      <h1>{blog.title}</h1>
      <p className="ba-article-deck">{plainText.slice(0, 210)}{plainText.length > 210 ? "…" : ""}</p>
      <div className="ba-article-byline">
        <div className="ba-byline-avatar">{author.charAt(0).toUpperCase()}</div>
        <div><strong>{author}</strong><span>Published {publishedDate}</span></div>
        <div className="ba-article-stats"><span><Clock3 size={14}/>{readingTime} min</span><span><Heart size={14}/>{blog.likes?.length || 0}</span><span><Eye size={14}/>{blog.views || 0}</span></div>
      </div>
      {blog.image && <figure className="ba-article-cover"><img src={blog.image} alt={blog.title} /><figcaption>FROM THE BIOARCHIVE COLLECTION · {publishedDate.toUpperCase()}</figcaption></figure>}
    </header>
  );
}
export default BlogHero;
