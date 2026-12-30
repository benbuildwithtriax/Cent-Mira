import { Navigate, NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Icon, type IconName } from "../../components/Icon";
import { Loading } from "../../components/ui";
import { useAuth } from "../../context/auth";
import { useToast } from "../../context/toast";
import { formatDate } from "../../lib/format";
import Addresses from "./Addresses";
import Orders from "./Orders";
import Overview from "./Overview";
import Preferences from "./Preferences";
import Profile from "./Profile";
import Security from "./Security";
import Wishlist from "./Wishlist";
import "../../styles/shopping.css";
import "../../styles/account.css";

const NAV: { to: string; label: string; icon: IconName; end?: boolean }[] = [
  { to: "/account", label: "Overview", icon: "home", end: true },
  { to: "/account/orders", label: "Orders", icon: "box" },
  { to: "/account/wishlist", label: "Wishlist", icon: "heart" },
  { to: "/account/addresses", label: "Addresses", icon: "pin" },
  { to: "/account/profile", label: "Profile", icon: "user" },
  { to: "/account/preferences", label: "Preferences", icon: "settings" },
  { to: "/account/security", label: "Security", icon: "lock" },
];

export default function Account() {
  const { user, ready, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const toast = useToast();

  if (!ready) {
    return (
      <div className="wrap section">
        <Loading label="Loading your account" />
      </div>
    );
  }
  if (!user) {
    return <Navigate to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`} replace state={{ notice: "Sign in to open your account." }} />;
  }

  async function signOut() {
    await logout();
    toast.success("You are signed out.");
    navigate("/", { replace: true });
  }

  const first = user.name.split(" ")[0];
  return (
    <div className="wrap acct">
      <header className="acct__head">
        <div className="acct__avatar" aria-hidden="true">
          {user.name.slice(0, 1).toUpperCase()}
        </div>
        <div>
          <p className="eyebrow">Your account</p>
          <h1 className="display display--m">
            Hello, <em className="clay">{first}.</em>
          </h1>
          <p className="muted">
            {user.email} · With us since {formatDate(user.created_at)}
          </p>
        </div>
      </header>

      <div className="acct__grid">
        <nav className="acct-nav" aria-label="Account">
          <ul>
            {NAV.map((item) => (
              <li key={item.to}>
                <NavLink to={item.to} end={item.end} className="acct-nav__link">
                  <Icon name={item.icon} size="sm" />
                  {item.label}
                </NavLink>
              </li>
            ))}
            {user.role === "admin" && (
              <li>
                <NavLink to="/admin" className="acct-nav__link">
                  <Icon name="chart" size="sm" />
                  Admin
                </NavLink>
              </li>
            )}
            <li className="acct-nav__out">
              <button type="button" className="acct-nav__link" onClick={() => void signOut()}>
                <Icon name="logout" size="sm" />
                Sign out
              </button>
            </li>
          </ul>
        </nav>

        <div className="acct__main page-enter" key={location.pathname}>
          <Routes>
            <Route index element={<Overview />} />
            <Route path="orders" element={<Orders />} />
            <Route path="wishlist" element={<Wishlist />} />
            <Route path="addresses" element={<Addresses />} />
            <Route path="profile" element={<Profile />} />
            <Route path="preferences" element={<Preferences />} />
            <Route path="security" element={<Security />} />
            <Route path="*" element={<Navigate to="/account" replace />} />
          </Routes>
        </div>
      </div>
    </div>
  );
}
