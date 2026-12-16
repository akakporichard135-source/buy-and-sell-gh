import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { ShoppingAssistant } from "../src/assistant/ShoppingAssistant";

const failingMockProvider = {
  async respond(): Promise<never> {
    await new Promise((resolve) => setTimeout(resolve, 500));
    throw new Error("Simulated provider unavailable");
  },
};

createRoot(document.getElementById("root")!).render(
  <StrictMode><BrowserRouter><ShoppingAssistant provider={failingMockProvider} /></BrowserRouter></StrictMode>,
);
