import { useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../../context/auth";
import { useSite } from "../../context/site";
import { Icon } from "../Icon";
import { Drawer } from "../ui";

/** Full-height navigation for phones and tablets: big serif links, two accordions. */
export function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { site } = useSite();
  const { user, logout } = useAuth();
  const [section, setSection] = useState<"shop" | "collections" | null>("shop");

  const toggle = (name: "shop" | "collections") => setSection(section === name ? null : name);

  return (
    <Drawer open={open} onClose={onClose} side="left" title="Menu">
      <nav className="mobile-nav" aria-label="Mobile">
        <div className="mobile-nav__group">
          <button type="button" className="mobile-nav__top" aria-expanded={section === "shop"} onClick={() => toggle("shop")}>
            Shop <Icon name={section === "shop" ? "minus" : "plus"} />
          </button>
          {section === "shop" && (
            <ul className="mobile-nav__sub">
              <li>
                <Link to="/shop">Shop all</Link>
              </li>
              {site.categories.map((category) => (
                <li key={category.id}>
                  <Link to={`/shop/${category.slug}`}>{category.name}</Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Link to="/shop?sort=newest" className="mobile-nav__top">
          New in
        </Link>
        <div className="mobile-nav__group">
          <button
            type="button"
            className="mobile-nav__top"
            aria-expanded={section === "collections"}
            onClick={() => toggle("collections")}
          >
            Collections <Icon name={section === "collections" ? "minus" : "plus"} />
          </button>
          {section === "collections" && (
            <ul className="mobile-nav__sub">
              <li>
                <Link to="/collections">All collections</Link>
              </li>
              {site.collections.map((collection) => (
                <li key={collection.id}>
                  <Link to={`/collections/${collection.slug}`}>{collection.name}</Link>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Link to="/shop?on_sale=1" className="mobile-nav__top mobile-nav__top--sale">
          Sale
        </Link>
        <Link to="/about" className="mobile-nav__top">
          Our story
        </Link>

        <ul className="mobile-nav__utility">
          <li>
            <Link to={user ? "/account" : "/login"}>
              <Icon name="user" size="sm" /> {user ? `Hi, ${user.name.split(" ")[0]}` : "Sign in or join"}
            </Link>
          </li>
          <li>
            <Link to="/account/wishlist">
              <Icon name="heart" size="sm" /> Wishlist
            </Link>
          </li>
          <li>
            <Link to="/track-order">
              <Icon name="truck" size="sm" /> Track an order
            </Link>
          </li>
          <li>
            <Link to="/help">
              <Icon name="return" size="sm" /> Delivery &amp; returns
            </Link>
          </li>
          {user?.role === "admin" && (
            <li>
              <Link to="/admin">
                <Icon name="settings" size="sm" /> Admin
              </Link>
            </li>
          )}
          {user && (
            <li>
              <button
                type="button"
                onClick={() => {
                  void logout();
                  onClose();
                }}
              >
                <Icon name="logout" size="sm" /> Sign out
              </button>
            </li>
          )}
        </ul>
      </nav>
    </Drawer>
  );
}
