import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { mockAiProvider } from "./mockAiProvider";
import { geminiAiProvider } from "./geminiAiProvider";
import { answerShoppingQuestion } from "./productSearchService";
import { productRecommendationLink } from "./mockProductCatalogue";
import type { AiResponseProvider } from "./aiProvider";
import type { AssistantAnswer, PublicProduct } from "./types";
import "./shoppingAssistant.css";

interface Message extends AssistantAnswer {
  role: "assistant" | "user";
}

interface ShoppingAssistantProps {
  provider?: AiResponseProvider;
}

function ProductLink({ product, onNavigate }: { product: PublicProduct; onNavigate: () => void }) {
  const link = productRecommendationLink(product);
  return <Link to={link.href} onClick={onNavigate}>{link.label}</Link>;
}

function ProductCard({ product, onNavigate }: { product: PublicProduct; onNavigate: () => void }) {
  return (
    <article className="ai-product">
      <h3>{product.name}</h3>
      <p>GH₵{product.displayPrice.toLocaleString()} · demonstration price</p>
      <p>{product.availability} · demonstration availability</p>
      <ProductLink product={product} onNavigate={onNavigate} />
    </article>
  );
}

function Comparison({ products, onNavigate }: { products: PublicProduct[]; onNavigate: () => void }) {
  const specifications = [...new Set(products.flatMap((product) => Object.keys(product.specifications)))];
  return (
    <div className="ai-comparison-scroll" role="region" aria-label="Product comparison" tabIndex={0}>
      <table className="ai-comparison">
        <caption>Mock product comparison</caption>
        <thead><tr><th scope="col">Specification</th>{products.map((product) => <th scope="col" key={product.name}>{product.name}</th>)}</tr></thead>
        <tbody>
          <tr><th scope="row">Demonstration price</th>{products.map((product) => <td key={product.name}>GH₵{product.displayPrice.toLocaleString()}</td>)}</tr>
          {specifications.map((specification) => <tr key={specification}>
            <th scope="row">{specification}</th>
            {products.map((product) => <td key={product.name}>{product.specifications[specification] ?? "Not listed in mock data"}</td>)}
          </tr>)}
          <tr><th scope="row">Demonstration availability</th>{products.map((product) => <td key={product.name}>{product.availability}</td>)}</tr>
          <tr><th scope="row">Product page</th>{products.map((product) => <td key={product.name}><ProductLink product={product} onNavigate={onNavigate} /></td>)}</tr>
        </tbody>
      </table>
    </div>
  );
}

export function ShoppingAssistant({ provider = mockAiProvider }: ShoppingAssistantProps) {
  const providerLabel = provider === mockAiProvider ? "Mock responses" : provider === geminiAiProvider ? "Gemini" : "Custom provider";
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [messages, setMessages] = useState<Message[]>([{ role: "assistant", text: "Hi! I can help compare and explore sample products. Prices and availability are demonstration data." , products: [] }]);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    if (open) {
      wasOpen.current = true;
      closeRef.current?.focus();
    } else if (wasOpen.current) {
      launcherRef.current?.focus();
      wasOpen.current = false;
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>("button:not(:disabled), input:not(:disabled), a[href]")];
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  async function send(value = input) {
    const question = value.trim();
    if (!question || busy) return;
    setInput("");
    setError("");
    setMessages((current) => [...current, { role: "user", text: question, products: [] }]);
    setBusy(true);
    try {
      const context = answerShoppingQuestion(question);
      const answer = await provider.respond(question, context);
      setMessages((current) => [...current, { role: "assistant", ...answer }]);
      setAnnouncement(answer.text);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Assistant unavailable. Please try again.";
      setError(message);
      setAnnouncement(message);
    } finally {
      setBusy(false);
    }
  }

  if (!open) return <button ref={launcherRef} className="ai-launch" aria-label="Open shopping assistant" onClick={() => setOpen(true)}>✦ <span>Ask us</span></button>;

  return (
    <>
    <div className="ai-backdrop" aria-hidden="true" onClick={() => setOpen(false)} />
    <section ref={dialogRef} className="ai-panel" role="dialog" aria-modal="true" aria-labelledby="ai-dialog-title">
      <header className="ai-header">
        <div><h2 id="ai-dialog-title">Shopping assistant</h2><p>{providerLabel} · sample products; prices and availability are demonstration data</p></div>
        <button ref={closeRef} type="button" aria-label="Close shopping assistant" onClick={() => setOpen(false)}>×</button>
      </header>
      <div className="ai-messages">
        {messages.map((message, index) => <article key={`${index}-${message.role}`} className={`ai-message ${message.role}`}>
          <p>{message.text}</p>
          {message.comparison && message.products.length === 2
            ? <Comparison products={message.products} onNavigate={() => setOpen(false)} />
            : message.products.map((product) => <ProductCard key={`${index}-${product.name}`} product={product} onNavigate={() => setOpen(false)} />)}
        </article>)}
        {busy && <p className="ai-status" role="status">Finding a good match…</p>}
        {error && <p className="ai-error" role="alert">{error}</p>}
      </div>
      <p className="sr-only" aria-live="polite" aria-atomic="true">{announcement}</p>
      {provider === geminiAiProvider && <p className="ai-privacy-notice" role="note">
        Messages you send may be processed by Google Gemini. Do not enter passwords, payment information, private account information, or sensitive personal information.
      </p>}
      <nav className="ai-suggestions" aria-label="Suggested questions">
        {["Compare these two phones", "iPhone under GH₵7,000", "MacBook Air specs"].map((question) =>
          <button key={question} type="button" onClick={() => void send(question)} disabled={busy}>{question}</button>)}
      </nav>
      <form onSubmit={(event) => { event.preventDefault(); void send(); }}>
        <label className="sr-only" htmlFor="ai-question">Ask a shopping question</label>
        <input id="ai-question" value={input} onChange={(event) => setInput(event.target.value)} placeholder="What are you shopping for?" autoComplete="off" />
        <button type="submit" disabled={busy || !input.trim()}>Send</button>
      </form>
    </section>
    </>
  );
}
