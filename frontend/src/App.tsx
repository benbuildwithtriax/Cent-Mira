import { lazy, Suspense } from "react";
import { Route, Routes } from "react-router-dom";
import { Layout, ScrollManager } from "./components/layout/Layout";
import { Loading } from "./components/ui";
import Home from "./pages/Home";
import NotFound from "./pages/NotFound";

// Every page beyond the homepage is its own chunk, so the first paint stays light.
const Shop = lazy(() => import("./pages/Shop"));
const Collections = lazy(() => import("./pages/Collections"));
const Collection = lazy(() => import("./pages/Collection"));
const Product = lazy(() => import("./pages/Product"));
const About = lazy(() => import("./pages/About"));
const Help = lazy(() => import("./pages/Help"));
const Bag = lazy(() => import("./pages/Bag"));
const Checkout = lazy(() => import("./pages/Checkout"));
const CheckoutCallback = lazy(() => import("./pages/CheckoutCallback"));
const SandboxPay = lazy(() => import("./pages/SandboxPay"));
const Order = lazy(() => import("./pages/Order"));
const TrackOrder = lazy(() => import("./pages/TrackOrder"));
const Login = lazy(() => import("./pages/Login"));
const Register = lazy(() => import("./pages/Register"));
const ForgotPassword = lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = lazy(() => import("./pages/ResetPassword"));
const Account = lazy(() => import("./pages/account/Account"));
const AdminApp = lazy(() => import("./admin/AdminApp"));

const fallback = (
  <div className="wrap section">
    <Loading />
  </div>
);

export default function App() {
  return (
    <>
      <ScrollManager />
      <Suspense fallback={fallback}>
        <Routes>
          <Route path="/admin/*" element={<AdminApp />} />
          <Route element={<Layout />}>
            <Route index element={<Home />} />
            <Route path="shop" element={<Shop />} />
            <Route path="shop/:category" element={<Shop />} />
            <Route path="collections" element={<Collections />} />
            <Route path="collections/:slug" element={<Collection />} />
            <Route path="products/:slug" element={<Product />} />
            <Route path="about" element={<About />} />
            <Route path="help" element={<Help />} />
            <Route path="bag" element={<Bag />} />
            <Route path="checkout" element={<Checkout />} />
            <Route path="checkout/callback" element={<CheckoutCallback />} />
            <Route path="pay/sandbox/:reference" element={<SandboxPay />} />
            <Route path="orders/:number" element={<Order />} />
            <Route path="track-order" element={<TrackOrder />} />
            <Route path="login" element={<Login />} />
            <Route path="register" element={<Register />} />
            <Route path="forgot-password" element={<ForgotPassword />} />
            <Route path="reset-password" element={<ResetPassword />} />
            <Route path="account/*" element={<Account />} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </>
  );
}
