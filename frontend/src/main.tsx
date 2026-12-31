import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/jost/wght.css";
import "@fontsource-variable/jost/wght-italic.css";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/components.css";
import "./styles/layout.css";
import "./styles/home.css";
import "./styles/pages.css";
import "./styles/brand.css";
import "./styles/emblem.css";
import App from "./App";
import { AuthProvider } from "./context/auth";
import { CartProvider } from "./context/cart";
import { SiteProvider } from "./context/site";
import { ToastProvider } from "./context/toast";
import { WishlistProvider } from "./context/wishlist";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ToastProvider>
      <BrowserRouter>
        <SiteProvider>
          <AuthProvider>
            <CartProvider>
              <WishlistProvider>
                <App />
              </WishlistProvider>
            </CartProvider>
          </AuthProvider>
        </SiteProvider>
      </BrowserRouter>
    </ToastProvider>
  </StrictMode>,
);
