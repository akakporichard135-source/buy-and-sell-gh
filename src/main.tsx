import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ProductCatalogProvider } from "./catalog/ProductCatalogContext";
import { CartProvider } from "./context/CartContext";
import "./index.css";
import "./styles/product-experience.css";
import "./styles/mobile-premium.css";
import "./styles/global-header.css";
import "./styles/homepage-reference.css";
import "./styles/apple-interactions.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <BrowserRouter>
      <ProductCatalogProvider>
        <CartProvider>
          <App />
        </CartProvider>
      </ProductCatalogProvider>
    </BrowserRouter>
  </StrictMode>,
);
