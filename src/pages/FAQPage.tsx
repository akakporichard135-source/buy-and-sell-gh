import { FAQList, faqs } from "../components/FAQList";
import { SEO } from "../components/SEO";
import { buildFaqJsonLd } from "../utils/structuredData";

export function FAQPage() {
  const faqJsonLd = buildFaqJsonLd(faqs.map((item) => ({ question: item.q, answer: item.a })));
  return (
    <>
      <SEO
        title="Frequently Asked Questions"
        description="Answers about original devices, trade-ins, delivery, inspection, warranty and pre-orders at Buy & Sell GH."
        jsonLd={faqJsonLd}
      />
      <section className="page-hero">
        <p className="eyebrow-dark">FAQ</p>
        <h1>Questions customers ask before buying</h1>
        <p>Clear guidance for original iPhones, trade-ins, inspection, pre-orders and delivery.</p>
      </section>
      <section className="section max-w-4xl"><FAQList /></section>
    </>
  );
}
