import { useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useProductCatalog } from "../catalog/ProductCatalogContext";
import { getProductShopBuyPath } from "../catalog/shopClassification";
import type { Product } from "../types/product";
import { assistantReplyText, buildAssistantCandidatePool, getSupportHandoff, isComparisonQuestion } from "./catalogueGrounding";
import { getShoppingAssistantProvider, isShoppingAssistantEnabled } from "./assistantConfig";
import { geminiAiProvider } from "./geminiAiProvider";
import { mockAiProvider } from "./mockAiProvider";
import type { AssistantCandidate, AssistantSelection } from "./types";
import "./shoppingAssistant.css";

interface Message {
  role: "assistant" | "user";
  text: string;
  productIds?: string[];
  handoff?: AssistantSelection["handoff"];
  comparison?: boolean;
}

function providerForRuntime() {
  const env = import.meta.env;
  return getShoppingAssistantProvider(env) === "gemini" ? geminiAiProvider : mockAiProvider;
}

function handoffHref(kind: NonNullable<AssistantSelection["handoff"]>): string {
  if (kind === "track-order") return "/track-order";
  if (kind === "shopping-information") return "/shopping-information";
  return "/contact";
}
function handoffCopy(kind: NonNullable<AssistantSelection["handoff"]>): string {
  if (kind === "track-order") return "For a private order update, use the secure order tracking page.";
  if (kind === "shopping-information") return "For payment and purchase arrangements, see the existing shopping information or contact our team.";
  return "For private account or administrator help, contact our support team.";
}

function ProductCard({ product }: { product: Product }) {
  const candidate = useMemo(() => buildAssistantCandidatePool(product.name, [product])[0], [product]);
  const path = getProductShopBuyPath(product);
  const description = product.shortDescription || product.description;
  return (
    <article className="bsg-ai-product-card">
      <div className="bsg-ai-product-heading">
        <div>
          <p className="bsg-ai-eyebrow">{product.condition} · {product.mainWebsiteSection || product.category}</p>
          <h3>{product.name}</h3>
        </div>
        <span className={`bsg-ai-availability ${candidate?.availability === "available" ? "is-available" : "is-unavailable"}`}>
          {candidate?.availability === "available" ? "Available" : "Unavailable"}
        </span>
      </div>
      <p className="bsg-ai-price">{candidate?.priceLabel || "Price unavailable"}</p>
      {description && <p className="bsg-ai-description">{description}</p>}
      {candidate?.specifications.length ? <ul className="bsg-ai-specs" aria-label={`${product.name} published specifications`}>
        {candidate.specifications.slice(0, 4).map((specification, index) => <li key={`${index}-${specification}`}>{specification}</li>)}
      </ul> : <p className="bsg-ai-muted">No additional specifications are listed in the catalogue.</p>}
      {candidate?.variants.some((variant) => variant.label) && <details className="bsg-ai-configurations">
        <summary>Recorded configurations</summary>
        <ul>
          {candidate.variants.filter((variant) => variant.label).slice(0, 4).map((variant, index) => <li key={`${index}-${variant.label}`}>
            <span>{variant.label}</span>
            <span>{variant.price ? `GH₵ ${Math.round(variant.price).toLocaleString("en-US")}` : "Price on enquiry"} · {variant.available ? "Available" : "Unavailable"}</span>
          </li>)}
        </ul>
      </details>}
      <Link className="bsg-ai-product-link" to={path}>View product <span aria-hidden="true">↗</span></Link>
    </article>
  );
}

function ComparisonTable({ products }: { products: Product[] }) {
  const facts = products.map((product) => buildAssistantCandidatePool(product.name, [product])[0]).filter((fact): fact is AssistantCandidate => Boolean(fact));
  const rows: Array<[string, (fact: AssistantCandidate) => string]> = [
    ["Price", (fact) => fact.priceLabel],
    ["Availability", (fact) => fact.availability === "available" ? "Available" : "Unavailable"],
    ["Condition", (fact) => fact.condition],
    ["Published specifications", (fact) => fact.specifications.join(" · ") || "Not listed"],
    ["Recorded configurations", (fact) => fact.variants.map((variant) => `${variant.label}: ${variant.price ? `GH₵ ${Math.round(variant.price).toLocaleString("en-US")}` : "Price on enquiry"} (${variant.available ? "available" : "unavailable"})`).join("; ") || "Not listed"],
  ];
  if (facts.length !== 2) return null;
  return <div className="bsg-ai-comparison-scroll" role="region" aria-label="Product comparison" tabIndex={0}>
    <table className="bsg-ai-comparison">
      <thead><tr><th scope="col">Details</th>{products.map((product) => <th scope="col" key={product.id}>{product.name}</th>)}</tr></thead>
      <tbody>{rows.map(([label, value]) => <tr key={label}><th scope="row">{label}</th>{facts.map((fact) => <td key={`${label}-${fact.assistantId}`}>{value(fact)}</td>)}</tr>)}
        <tr><th scope="row">Product page</th>{products.map((product) => <td key={product.id}><Link to={getProductShopBuyPath(product)}>View {product.name}</Link></td>)}</tr>
      </tbody>
    </table>
  </div>;
}

export function ShoppingAssistant() {
  const { activeProducts, loading, backendStatus } = useProductCatalog();
  const enabled = isShoppingAssistantEnabled(import.meta.env);
  const provider = useMemo(providerForRuntime, []);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant" as const, text: "Tell me what you’re looking for, a product type, model, feature, or budget. I’ll use the public catalogue to help you choose." },
  ]);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const messageListRef = useRef<HTMLDivElement>(null);

  if (!enabled) return null;

  async function send(value = input) {
    const question = value.trim();
    if (!question || question.length > 1_000 || busy) return;
    setInput("");
    setError("");
    setMessages((current) => [...current, { role: "user" as const, text: question }].slice(-8));
    setBusy(true);
    try {
      if (loading || backendStatus !== "supabase") {
        throw new Error("The live public catalogue is unavailable. Please try again in a moment.");
      }
      const handoff = getSupportHandoff(question);
      if (handoff) {
        setMessages((current) => [...current, { role: "assistant" as const, text: handoffCopy(handoff), handoff }].slice(-8));
        return;
      }
      let candidates = buildAssistantCandidatePool(question, activeProducts);
      const previousSuggestedIds = [...(messages[messages.length - 1]?.productIds ?? [])].slice(0, 4);
      if (previousSuggestedIds.length) {
        const previousProducts = previousSuggestedIds
          .map((id) => activeProducts.find((product) => product.id === id))
          .filter((product): product is Product => Boolean(product && !product.archived && product.available !== false));
        const previousCandidates = buildAssistantCandidatePool("", previousProducts);
        const ids = new Set(candidates.map((candidate) => candidate.assistantId));
        const followUpReference = /\b(that|this|it|those|them|what about|how about|the other)\b/i.test(question);
        const additional = previousCandidates.filter((candidate) => !ids.has(candidate.assistantId));
        candidates = (followUpReference ? [...additional, ...candidates] : [...candidates, ...additional]).slice(0, 6);
      }
      if (isComparisonQuestion(question) && candidates.length < 2) {
        setMessages((current) => [...current, { role: "assistant" as const, text: assistantReplyText(question, candidates), productIds: candidates.map((candidate) => candidate.assistantId), comparison: isComparisonQuestion(question) && candidates.length === 2 }].slice(-8));
        return;
      }
      if (!candidates.length) {
        setMessages((current) => [...current, { role: "assistant" as const, text: assistantReplyText(question, []) }].slice(-8));
        return;
      }
      const result = await provider.select(question, candidates, previousSuggestedIds);
      if (result.handoff) {
        setMessages((current) => [...current, { role: "assistant" as const, text: handoffCopy(result.handoff!), handoff: result.handoff }].slice(-8));
        return;
      }
      const approvedCandidates = new Map(candidates.map((candidate) => [candidate.assistantId, candidate]));
      const productIds = result.productIds.filter((id) => approvedCandidates.has(id) && activeProducts.some((product) => product.id === id && !product.archived && product.available !== false));
      const selected = productIds.map((id) => approvedCandidates.get(id)!).filter(Boolean);
      setMessages((current) => [...current, { role: "assistant" as const, text: assistantReplyText(question, selected), productIds, comparison: isComparisonQuestion(question) && selected.length === 2 }].slice(-8));
      requestAnimationFrame(() => messageListRef.current?.scrollTo({ top: messageListRef.current.scrollHeight, behavior: "smooth" }));
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Shopping assistant is unavailable. Please try again.";
      setError(message);
    } finally {
      setBusy(false);
      window.setTimeout(() => inputRef.current?.focus(), 0);
    }
  }

  const providerLabel = provider === geminiAiProvider ? "AI product matching" : "Catalogue preview";
  const suggestionPrompts = ["Compare iPhones", "MacBook under GH₵10,000", "What is in stock?"];

  return (
    <div className="bsg-ai-widget">
      {open ? <section className="bsg-ai-panel" aria-labelledby="bsg-ai-title" aria-describedby="bsg-ai-privacy">
        <header className="bsg-ai-header">
          <div className="bsg-ai-mark" aria-hidden="true">✦</div>
          <div className="bsg-ai-title-wrap">
            <p className="bsg-ai-eyebrow">BUY &amp; SELL GH</p>
            <h2 id="bsg-ai-title">Shopping assistant</h2>
            <p>{providerLabel} · public catalogue</p>
          </div>
          <button className="bsg-ai-icon-button" type="button" aria-label="Close shopping assistant" onClick={() => { setOpen(false); launcherRef.current?.focus(); }}>×</button>
        </header>
        <div className="bsg-ai-message-list" ref={messageListRef} aria-live="polite" aria-relevant="additions text">
          {messages.map((message, index) => <article key={`${index}-${message.role}`} className={`bsg-ai-message is-${message.role}`}>
            <p>{message.text}</p>
            {message.handoff && <Link className="bsg-ai-handoff-link" to={handoffHref(message.handoff)} onClick={() => setOpen(false)}>
              {message.handoff === "track-order" ? "Open order tracking" : message.handoff === "shopping-information" ? "View shopping information" : "Contact support"}
            </Link>}
            {(() => {
              const products = (message.productIds ?? []).map((id) => activeProducts.find((item) => item.id === id && !item.archived && item.available !== false)).filter((product): product is Product => Boolean(product));
              if (message.comparison && products.length === 2) return <ComparisonTable products={products} />;
              return products.map((product) => <ProductCard key={product.id} product={product} />);
            })()}
          </article>)}
          {busy && <p className="bsg-ai-status" role="status">Checking catalogue matches…</p>}
          {error && <p className="bsg-ai-error" role="alert">{error}</p>}
        </div>
        <p className="bsg-ai-privacy" id="bsg-ai-privacy">Please don’t enter passwords, payment details, order numbers, or private account information. Only the current question and a small set of public product facts are sent for matching. No conversation history is saved.</p>
        <nav className="bsg-ai-prompts" aria-label="Suggested shopping questions">
          {suggestionPrompts.map((prompt) => <button type="button" key={prompt} onClick={() => void send(prompt)} disabled={busy}>{prompt}</button>)}
        </nav>
        <form className="bsg-ai-form" onSubmit={(event) => { event.preventDefault(); void send(); }}>
          <label className="sr-only" htmlFor="bsg-ai-question">Ask a shopping question</label>
          <input ref={inputRef} id="bsg-ai-question" value={input} maxLength={1_000} onChange={(event) => setInput(event.target.value)} placeholder="Ask about products or your budget" autoComplete="off" />
          <button type="submit" disabled={busy || !input.trim()}>Send</button>
        </form>
      </section> : <button ref={launcherRef} className="bsg-ai-launcher" type="button" aria-label="Open shopping assistant" aria-expanded="false" onClick={() => { setOpen(true); requestAnimationFrame(() => inputRef.current?.focus()); }}>
        <span aria-hidden="true">✦</span><span>Ask us</span>
      </button>}
    </div>
  );
}
