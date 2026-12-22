import { useState } from "react";
import { Link, NavLink, useNavigate } from "react-router-dom";
import { ArrowUpRight, Menu, Moon, Sun, X, PenLine } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { useTheme } from "../../context/ThemeContext";

function Navbar() {
  const { user, isAuthenticated, logout } = useAuth();
  const { darkMode, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const closeMenu = () => setMenuOpen(false);
  const handleLogout = () => {
    logout();
    setProfileOpen(false);
    closeMenu();
    navigate("/login");
  };

  const navClass = ({ isActive }) => `ba-nav-link${isActive ? " is-active" : ""}`;

  return (
    <header className="ba-header">
      <div className="ba-header-inner">
        <Link to="/" className="ba-wordmark" onClick={closeMenu} aria-label="BioArchive home">
          <span className="ba-wordmark-symbol">b.</span>
          <span>bioarchive</span>
        </Link>

        <nav className="ba-desktop-nav" aria-label="Main navigation">
          <NavLink to="/" end className={navClass}>The journal</NavLink>
          <NavLink to="/search" className={navClass}>Explore</NavLink>
          {isAuthenticated && <NavLink to="/dashboard" className={navClass}>Your space</NavLink>}
        </nav>

        <div className="ba-header-actions">
          <button className="ba-icon-button" onClick={toggleTheme} aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}>
            {darkMode ? <Sun size={17} /> : <Moon size={17} />}
          </button>
          {isAuthenticated ? (
            <>
              <Link to="/create-blog" className="ba-write-link"><PenLine size={15} /> Write a story <ArrowUpRight size={15} /></Link>
              <div className="ba-profile-wrap">
                <button className="ba-avatar-button" onClick={() => setProfileOpen(!profileOpen)} aria-label="Open account menu">
                  {user?.avatar ? <img src={user.avatar} alt="" /> : (user?.name?.charAt(0) || "U").toUpperCase()}
                </button>
                {profileOpen && (
                  <div className="ba-profile-menu">
                    <div className="ba-profile-heading"><strong>{user?.name}</strong><span>{user?.email}</span></div>
                    <Link to="/profile" onClick={() => setProfileOpen(false)}>Profile</Link>
                    <Link to="/bookmarks" onClick={() => setProfileOpen(false)}>Saved stories</Link>
                    <Link to="/reading-history" onClick={() => setProfileOpen(false)}>Reading history</Link>
                    <Link to="/drafts" onClick={() => setProfileOpen(false)}>Drafts</Link>
                    <button onClick={handleLogout}>Sign out</button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <>
              <Link to="/login" className="ba-login-link">Sign in</Link>
              <Link to="/register" className="ba-write-link">Join the journal <ArrowUpRight size={15} /></Link>
            </>
          )}
        </div>

        <button className="ba-mobile-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? "Close menu" : "Open menu"}>
          {menuOpen ? <X size={22} /> : <Menu size={22} />}
        </button>
      </div>

      {menuOpen && (
        <nav className="ba-mobile-nav" aria-label="Mobile navigation">
          <NavLink to="/" end onClick={closeMenu}>The journal <ArrowUpRight size={17} /></NavLink>
          <NavLink to="/search" onClick={closeMenu}>Explore the archive <ArrowUpRight size={17} /></NavLink>
          {isAuthenticated ? (
            <>
              <NavLink to="/dashboard" onClick={closeMenu}>Your space <ArrowUpRight size={17} /></NavLink>
              <NavLink to="/create-blog" onClick={closeMenu}>Write a story <ArrowUpRight size={17} /></NavLink>
              <NavLink to="/profile" onClick={closeMenu}>Profile <ArrowUpRight size={17} /></NavLink>
              <button onClick={handleLogout}>Sign out</button>
            </>
          ) : (
            <>
              <NavLink to="/login" onClick={closeMenu}>Sign in <ArrowUpRight size={17} /></NavLink>
              <NavLink to="/register" onClick={closeMenu}>Join the journal <ArrowUpRight size={17} /></NavLink>
            </>
          )}
          <button className="ba-mobile-theme" onClick={toggleTheme}>{darkMode ? "Light theme" : "Dark theme"}</button>
        </nav>
      )}
    </header>
  );
}

export default Navbar;
