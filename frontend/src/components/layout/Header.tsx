import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useAuth } from "../../context/auth";
import { useCart } from "../../context/cart";
import { useSite } from "../../context/site";
import { useWishlist } from "../../context/wishlist";
import { Icon } from "../Icon";
import { Img } from "../Img";
import { MobileNav } from "./MobileNav";
import { SearchOverlay } from "./SearchOverlay";

function Announcement() {
  const { site } = useSite();
  const messages = site.announcement.enabled ? site.announcement.messages : [];
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (messages.length < 2) return;
    const timer = window.setInterval(() => setIndex((value) => (value + 1) % messages.length), 4500);
    return () => window.clearInterval(timer);
  }, [messages.length]);

  if (!messages.length) return null;
  return (
    <div className="announce" role="region" aria-label="Announcements">
      <p key={index} className="announce__text">
        {messages[index % messages.length]}
      </p>
    </div>
  );
}

export function Wordmark({ onClick }: { onClick?: () => void }) {
  return (
    <Link to="/" className="wordmark" aria-label="Cent Mira — home" onClick={onClick}>
      Cent <em>Mira</em>
      <span className="wordmark__dot" aria-hidden="true" />
    </Link>
  );
}

type Menu = "shop" | "collections" | null;

export function Header() {
  const { site } = useSite();
  const { user } = useAuth();
  const { cart, bump, openDrawer } = useCart();
  const wishlist = useWishlist();
  const location = useLocation();
  const [menu, setMenu] = useState<Menu>(null);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const closeTimer = useRef<number | null>(null);
  const lastY = useRef(0);

  // Close every layer when the route changes.
  useEffect(() => {
    setMenu(null);
    setMobileOpen(false);
    setSearchOpen(false);
  }, [location.pathname, location.search]);

  // Hide on the way down, return on the way up.
  useEffect(() => {
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        const y = window.scrollY;
        setScrolled(y > 8);
        if (y > 240 && y > lastY.current + 4) setHidden(true);
        else if (y < lastY.current - 4) setHidden(false);
        lastY.current = y;
        frame = 0;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!menu) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setMenu(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menu]);

  const open = (name: Menu) => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    setMenu(name);
  };
  const closeSoon = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setMenu(null), 160);
  };

  const featured = site.collections.filter((collection) => collection.is_featured).slice(0, 2);
  const bagLabel = `Shopping bag, ${cart.item_count} ${cart.item_count === 1 ? "item" : "items"}`;

  return (
    <>
      <Announcement />
      <header
        className={`site-header ${hidden && !menu ? "is-hidden" : ""} ${scrolled ? "is-scrolled" : ""}`}
        onMouseLeave={closeSoon}
      >
        <div className="wrap site-header__bar">
          <button
            type="button"
            className="icon-btn hide-desktop"
            onClick={() => setMobileOpen(true)}
            aria-label="Open menu"
            aria-expanded={mobileOpen}
          >
            <Icon name="menu" />
          </button>

          <Wordmark />

          <nav className="primary-nav hide-mobile" aria-label="Main">
            <button
              type="button"
              className={`primary-nav__link ${menu === "shop" ? "is-open" : ""}`}
              aria-expanded={menu === "shop"}
              aria-controls="mega-shop"
              onMouseEnter={() => open("shop")}
              onClick={() => setMenu(menu === "shop" ? null : "shop")}
            >
              Shop <Icon name="chevron" size="sm" />
            </button>
            <NavLink to="/shop?sort=newest" className="primary-nav__link" onMouseEnter={() => open(null)}>
              New in
            </NavLink>
            <button
              type="button"
              className={`primary-nav__link ${menu === "collections" ? "is-open" : ""}`}
              aria-expanded={menu === "collections"}
              aria-controls="mega-collections"
              onMouseEnter={() => open("collections")}
              onClick={() => setMenu(menu === "collections" ? null : "collections")}
            >
              Collections <Icon name="chevron" size="sm" />
            </button>
            <NavLink to="/shop?on_sale=1" className="primary-nav__link primary-nav__link--sale" onMouseEnter={() => open(null)}>
              Sale
            </NavLink>
            <NavLink to="/about" className="primary-nav__link" onMouseEnter={() => open(null)}>
              Our story
            </NavLink>
          </nav>

          <div className="site-header__actions">
            <button type="button" className="icon-btn" onClick={() => setSearchOpen(true)} aria-label="Search">
              <Icon name="search" />
            </button>
            <Link to={user ? "/account" : "/login"} className="icon-btn hide-mobile" aria-label={user ? "Your account" : "Sign in"}>
              <Icon name="user" />
              {user && <span className="icon-btn__dot" aria-hidden="true" />}
            </Link>
            <Link to="/account/wishlist" className="icon-btn hide-mobile" aria-label={`Wishlist, ${wishlist.ids.size} saved`}>
              <Icon name="heart" />
              {wishlist.ids.size > 0 && <span className="icon-btn__count">{wishlist.ids.size}</span>}
            </Link>
            <button type="button" className="icon-btn" onClick={openDrawer} aria-label={bagLabel}>
              <Icon name="bag" />
              {cart.item_count > 0 && (
                <span key={bump} className="icon-btn__count icon-btn__count--bag">
                  {cart.item_count}
                </span>
              )}
            </button>
          </div>
        </div>

        <div id="mega-shop" className="mega" hidden={menu !== "shop"} onMouseEnter={() => open("shop")}>
          <div className="wrap mega__grid">
            <div>
              <p className="label muted">By category</p>
              <ul className="mega__list">
                <li>
                  <Link to="/shop">Shop all</Link>
                </li>
                {site.categories.map((category) => (
                  <li key={category.id}>
                    <Link to={`/shop/${category.slug}`}>{category.name}</Link>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="label muted">Start here</p>
              <ul className="mega__sublist">
                <li>
                  <Link to="/shop?sort=newest">New arrivals</Link>
                </li>
                <li>
                  <Link to="/shop?sort=best_selling">Best sellers</Link>
                </li>
                <li>
                  <Link to="/shop?featured=1">Featured pieces</Link>
                </li>
                <li>
                  <Link to="/shop?on_sale=1">On sale</Link>
                </li>
                <li>
                  <Link to="/shop?in_stock=1">In stock now</Link>
                </li>
              </ul>
            </div>
            {featured.map((collection) => (
              <Link key={collection.id} to={`/collections/${collection.slug}`} className="mega__tile">
                <Img src={collection.image_url} alt="" ratio="4 / 5" sizes="20vw" />
                <span className="mega__tile-text">
                  <span className="label">The edit</span>
                  <span className="mega__tile-name">{collection.name}</span>
                </span>
              </Link>
            ))}
          </div>
        </div>

        <div id="mega-collections" className="mega" hidden={menu !== "collections"} onMouseEnter={() => open("collections")}>
          <div className="wrap mega__collections">
            {site.collections.slice(0, 5).map((collection, index) => (
              <Link key={collection.id} to={`/collections/${collection.slug}`} className="mega__collection">
                <Img src={collection.image_url} alt="" ratio="3 / 4" sizes="18vw" />
                <span className="kicker">
                  <span className="kicker__no">N°{String(index + 1).padStart(2, "0")}</span>
                </span>
                <span className="mega__tile-name">{collection.name}</span>
                <span className="mega__tagline">{collection.tagline}</span>
              </Link>
            ))}
          </div>
        </div>
      </header>

      <MobileNav open={mobileOpen} onClose={() => setMobileOpen(false)} />
      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </>
  );
}
