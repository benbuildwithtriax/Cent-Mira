import { useEffect, useState } from "react";
import { Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "../components/Icon";
import { Button, ButtonLink, Loading } from "../components/ui";
import { useAuth } from "../context/auth";
import { useEscape, useLockBodyScroll, useTitle } from "../lib/hooks";
import "../styles/admin.css";
import Content from "./pages/Content";
import Coupons from "./pages/Coupons";
import CustomerDetail from "./pages/CustomerDetail";
import Customers from "./pages/Customers";
import Dashboard from "./pages/Dashboard";
import Inventory from "./pages/Inventory";
import OrderDetail from "./pages/OrderDetail";
import Orders from "./pages/Orders";
import ProductEdit from "./pages/ProductEdit";
import Products from "./pages/Products";
import Reviews from "./pages/Reviews";
import Settings from "./pages/Settings";
import Shipping from "./pages/Shipping";
import Subscribers from "./pages/Subscribers";
import Taxonomy from "./pages/Taxonomy";

const NAV: { heading: string; items: { to: string; label: string; icon: string; end?: boolean }[] }[] = [
  {
    heading: "Overview",
    items: [{ to: "/admin", label: "Dashboard", icon: "chart", end: true }],
  },
  {
    heading: "Sell",
    items: [
      { to: "/admin/orders", label: "Orders", icon: "box" },
      { to: "/admin/customers", label: "Customers", icon: "users" },
      { to: "/admin/reviews", label: "Reviews", icon: "star" },
    ],
  },
  {
    heading: "Catalogue",
    items: [
      { to: "/admin/products", label: "Products", icon: "tag" },
      { to: "/admin/inventory", label: "Inventory", icon: "layers" },
      { to: "/admin/categories", label: "Categories", icon: "grid" },
      { to: "/admin/collections", label: "Collections", icon: "leaf" },
    ],
  },
  {
    heading: "Marketing",
    items: [
      { to: "/admin/coupons", label: "Coupons", icon: "ticket" },
      { to: "/admin/content", label: "Homepage content", icon: "home" },
      { to: "/admin/subscribers", label: "Newsletter", icon: "mail" },
    ],
  },
  {
    heading: "Store",
    items: [
      { to: "/admin/shipping", label: "Delivery options", icon: "truck" },
      { to: "/admin/settings", label: "Store settings", icon: "settings" },
    ],
  },
];

function Brand() {
  return (
    <Link to="/admin" className="adm-brand">
      Cent <em>Mira</em>
      <span>Back office</span>
    </Link>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  return (
    <nav className="adm-nav" aria-label="Back office">
      {NAV.map((group) => (
        <div key={group.heading} className="adm-nav__group">
          <p className="adm-nav__heading">{group.heading}</p>
          <ul>
            {group.items.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className="adm-nav__link" onClick={onNavigate}>
                  <Icon name={item.icon} size="sm" />
                  {item.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

function NotAuthorised() {
  const { user, logout } = useAuth();
  useTitle("Not authorised");
  return (
    <main className="adm-gate">
      <p className="adm-gate__code" aria-hidden="true">
        4<em>0</em>3
      </p>
      <h1 className="display display--m">This area is for store staff.</h1>
      <p className="lede">
        You are signed in as {user?.email}, which is a customer account. If you should have access, ask a store
        administrator to grant it.
      </p>
      <div className="cluster" style={{ justifyContent: "center" }}>
        <ButtonLink to="/">Back to the shop</ButtonLink>
        <Button variant="ghost" onClick={() => void logout()}>
          Sign out
        </Button>
      </div>
    </main>
  );
}

function Missing() {
  return (
    <div className="adm-empty">
      <h1 className="adm-title">Page not found</h1>
      <p className="adm-muted">That back-office page does not exist.</p>
      <ButtonLink to="/admin" variant="ghost" size="sm">
        Go to the dashboard
      </ButtonLink>
    </div>
  );
}

export default function AdminApp() {
  const { user, ready, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  useTitle("Back office");
  useLockBodyScroll(menuOpen);
  useEscape(menuOpen, () => setMenuOpen(false));

  useEffect(() => setMenuOpen(false), [location.pathname]);
  useEffect(() => {
    document.body.classList.add("adm-body");
    return () => document.body.classList.remove("adm-body");
  }, []);

  if (!ready) {
    return (
      <div className="adm-gate">
        <Loading label="Checking your session" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace />;
  }
  if (user.role !== "admin") return <NotAuthorised />;

  async function signOut() {
    await logout();
    navigate("/login?next=/admin", { replace: true });
  }

  return (
    <div className="adm">
      <a href="#adm-main" className="skip-link">
        Skip to content
      </a>
      <aside className="adm-side">
        <Brand />
        <Sidebar />
        <Link to="/" className="adm-side__store">
          <Icon name="external" size="sm" /> View storefront
        </Link>
      </aside>

      {menuOpen && (
        <>
          <div className="scrim" onClick={() => setMenuOpen(false)} aria-hidden="true" />
          <div className="adm-side adm-side--drawer" role="dialog" aria-modal="true" aria-label="Back office menu">
            <div className="adm-side__top">
              <Brand />
              <button type="button" className="icon-btn" onClick={() => setMenuOpen(false)} aria-label="Close menu">
                <Icon name="close" />
              </button>
            </div>
            <Sidebar onNavigate={() => setMenuOpen(false)} />
            <Link to="/" className="adm-side__store">
              <Icon name="external" size="sm" /> View storefront
            </Link>
          </div>
        </>
      )}

      <div className="adm-main">
        <header className="adm-top">
          <button type="button" className="icon-btn adm-top__menu" onClick={() => setMenuOpen(true)} aria-label="Open menu" aria-expanded={menuOpen}>
            <Icon name="menu" />
          </button>
          <span className="adm-top__brand">
            Cent <em>Mira</em>
          </span>
          <div className="adm-top__right">
            <Link to="/" className="adm-top__store">
              <Icon name="external" size="sm" /> <span>Storefront</span>
            </Link>
            <span className="adm-user" title={user.email}>
              <span className="adm-user__avatar" aria-hidden="true">
                {user.name.slice(0, 1).toUpperCase()}
              </span>
              <span className="adm-user__name">{user.name}</span>
            </span>
            <button type="button" className="adm-top__out" onClick={() => void signOut()}>
              <Icon name="logout" size="sm" /> <span>Sign out</span>
            </button>
          </div>
        </header>
        <main id="adm-main" className="adm-content" tabIndex={-1}>
          <Routes>
            <Route index element={<Dashboard />} />
            <Route path="orders" element={<Orders />} />
            <Route path="orders/:number" element={<OrderDetail />} />
            <Route path="customers" element={<Customers />} />
            <Route path="customers/:id" element={<CustomerDetail />} />
            <Route path="reviews" element={<Reviews />} />
            <Route path="products" element={<Products />} />
            <Route path="products/new" element={<ProductEdit key="new" />} />
            <Route path="products/:id" element={<ProductEdit />} />
            <Route path="inventory" element={<Inventory />} />
            <Route path="categories" element={<Taxonomy key="categories" kind="categories" />} />
            <Route path="collections" element={<Taxonomy key="collections" kind="collections" />} />
            <Route path="coupons" element={<Coupons />} />
            <Route path="content" element={<Content />} />
            <Route path="subscribers" element={<Subscribers />} />
            <Route path="shipping" element={<Shipping />} />
            <Route path="settings" element={<Settings />} />
            <Route path="*" element={<Missing />} />
          </Routes>
        </main>
      </div>
    </div>
  );
}
