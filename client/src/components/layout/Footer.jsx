import { Link } from "react-router-dom";
import { ArrowUpRight } from "lucide-react";

function Footer() {
  return (
    <footer className="ba-footer">
      <div className="ba-footer-inner">
        <div className="ba-footer-top">
          <div>
            <Link to="/" className="ba-footer-brand"><span>b.</span> bioarchive</Link>
            <p>A home for ideas worth keeping.<br />Read with curiosity. Write with intention.</p>
          </div>
          <div className="ba-footer-links">
            <div><span className="ba-footer-label">Read</span><Link to="/">The journal</Link><Link to="/search">Explore stories</Link><Link to="/bookmarks">Saved stories</Link></div>
            <div><span className="ba-footer-label">Contribute</span><Link to="/create-blog">Write a story</Link><Link to="/dashboard">Your space</Link><Link to="/profile">Your profile</Link></div>
          </div>
        </div>
        <div className="ba-footer-bottom">
          <span>© {new Date().getFullYear()} BIOARCHIVE — AN OPEN JOURNAL</span>
          <span>MADE FOR THE CURIOUS <ArrowUpRight size={13} /></span>
        </div>
      </div>
    </footer>
  );
}
export default Footer;
