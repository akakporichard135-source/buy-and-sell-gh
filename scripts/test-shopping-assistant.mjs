import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { testGeminiEndpoint } from "./test-gemini-endpoint.mjs";

export async function testShoppingAssistant(root, outdir) {
  const outfile = path.join(outdir, "shoppingAssistant.mjs");
  await build({ entryPoints: [path.join(root, "src/assistant/productSearchService.ts")], outfile, bundle: true, format: "esm", platform: "node" });
  const service = await import(pathToFileURL(outfile).href);
  for (const [phrase, expected] of [["phones", "phones"], ["MacBook", "laptops"], ["iPad tablet", "tablets"], ["smartwatch", "watches"], ["earbuds", "earphones"], ["phone charger", "accessories"]]) {
    assert.equal(service.detectCategory(phrase), expected, `category intent for ${phrase}`);
  }
  assert.equal(service.searchProducts("iPhone 15")[0].name, "iPhone 15");
  assert.deepEqual(service.recommendByBudget(7000, "phones").map((p) => p.name), ["iPhone 14"]);
  assert.deepEqual(service.recommendByBudget(16000, "laptops").map((p) => p.name), ["MacBook Air 13-inch"]);
  assert.match(service.answerShoppingQuestion("Best laptop for my budget").text, /approximate budget/i);
  assert.equal(service.answerShoppingQuestion("MacBook Air specs").products[0].name, "MacBook Air 13-inch");
  assert.deepEqual(service.answerShoppingQuestion("iPhone under GH₵7,000").products.map((p) => p.category), ["phones"]);
  assert.equal(service.answerShoppingQuestion("Compare these two phones").products.length, 2);
  assert.equal(service.answerShoppingQuestion("Compare these two phones").comparison, true);
  assert.match(service.answerShoppingQuestion("USB-C adapter compatible with iPhone 15").text, /explicit mock data/);
  assert.match(service.answerShoppingQuestion("latest exchange rates").text, /cannot answer/i);
  assert.throws(() => service.answerShoppingQuestion(" "), /Enter a shopping question/);
  assert.deepEqual(service.recommendByBudget(-1), []);

  await build({ entryPoints: [path.join(root, "src/assistant/mockProductCatalogue.ts")], outfile: path.join(outdir, "mockProductCatalogue.mjs"), bundle: true, format: "esm", platform: "node" });
  const productModule = await import(pathToFileURL(path.join(outdir, "mockProductCatalogue.mjs")).href);
  const withPrivateFields = { ...productModule.MOCK_PRODUCTS[0], sku: "private", stockQuantity: 123, internalTags: ["hidden"] };
  assert.deepEqual(Object.keys(productModule.toPublicProduct(withPrivateFields)).sort(), [...productModule.PUBLIC_PRODUCT_FIELDS].sort());
  for (const product of productModule.MOCK_PRODUCTS) {
    assert.ok(product.productPath || product.categoryPath, `${product.name} has an explicit route`);
    const link = productModule.productRecommendationLink(product);
    assert.equal(link.href, product.productPath ?? product.categoryPath, `${product.name} recommendation has an explicit target`);
    assert.ok(link.label.length > 0, `${product.name} recommendation link has a useful accessible label`);
    assert.ok(product.categoryPath.startsWith("/"), `${product.name} category route is local`);
  }
  const appSource = await readFile(path.join(root, "src/App.tsx"), "utf8");
  for (const product of productModule.MOCK_PRODUCTS) {
    if (product.productPath) {
      assert.ok(appSource.includes('path="/product/:slug"'), "product links use the existing product route");
      const seedSource = await readFile(path.join(root, "src/data/products.ts"), "utf8");
      assert.ok(seedSource.includes(`slug: "${product.slug}"`), `${product.name} slug exists in local catalogue seed`);
    } else assert.ok(appSource.includes(`path="${product.categoryPath}"`), `${product.name} uses a declared category route`);
  }
  const files = ["types.ts", "mockProductCatalogue.ts", "productSearchService.ts", "aiProvider.ts", "mockAiProvider.ts", "assistantConfig.ts"];
  const sources = await Promise.all(files.map((name) => readFile(path.join(root, "src/assistant", name), "utf8")));
  const assistantCode = sources.join("\n").replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, "");
  assert.doesNotMatch(assistantCode, /createClient|\.from\s*\(|fetch\s*\(|service.?role|customer|payment|order/i, "assistant source has no network or private-data access");
  const component = await readFile(path.join(root, "src/assistant/ShoppingAssistant.tsx"), "utf8");
  assert.match(component, /role="dialog" aria-modal="true"/);
  assert.match(component, /event\.key === "Escape"/);
  assert.match(component, /aria-live="polite" aria-atomic="true"/);
  assert.match(component, /catch \(cause\)/);
  assert.match(component, /setBusy\(true\)/);
  assert.match(component, /setBusy\(false\)/);
  assert.match(component, /role="alert"/);
  assert.match(component, /aria-modal="true"/);
  assert.match(component, /shiftKey/);
  assert.match(component, /launcherRef\.current\?\.focus\(\)/);
  assert.match(component, /Messages you send may be processed by Google Gemini/);
  assert.match(component, /Do not enter passwords, payment information, private account information, or sensitive personal information/);
  assert.doesNotMatch(component, /localStorage|sessionStorage/);
  const configOut = path.join(outdir, "assistantConfig.mjs");
  await build({ entryPoints: [path.join(root, "src/assistant/assistantConfig.ts")], outfile: configOut, bundle: true, format: "esm", platform: "node" });
  const config = await import(pathToFileURL(configOut).href);
  assert.equal(config.isShoppingAssistantEnabled({ PROD: true }), false);
  assert.equal(config.isShoppingAssistantEnabled({ PROD: true, VITE_ENABLE_AI_ASSISTANT: "true" }), false);
  assert.equal(config.isShoppingAssistantEnabled({ PROD: true, VITE_ENABLE_AI_ASSISTANT: "true", VITE_ENABLE_AI_ASSISTANT_IN_PRODUCTION: "true" }), true);
  assert.equal(config.isShoppingAssistantEnabled({ PROD: false, VITE_ENABLE_AI_ASSISTANT: "true" }), true);
  assert.equal(config.getShoppingAssistantProvider({}), "mock", "mock provider is the default");
  assert.equal(config.getShoppingAssistantProvider({ VITE_AI_ASSISTANT_PROVIDER: "gemini" }), "gemini", "Gemini mode is selected explicitly");
  const providerOut = path.join(outdir, "mockAiProvider.mjs");
  await build({ entryPoints: [path.join(root, "src/assistant/mockAiProvider.ts")], outfile: providerOut, bundle: true, format: "esm", platform: "node" });
  const { mockAiProvider } = await import(pathToFileURL(providerOut).href);
  const context = service.answerShoppingQuestion("iPhone 15");
  const started = Date.now();
  assert.equal((await mockAiProvider.respond("iPhone 15", context)).products.length, 1);
  assert.ok(Date.now() - started >= 450, "mock provider exposes an observable loading interval");
  const failingProvider = { respond: async () => { throw new Error("provider offline"); } };
  await assert.rejects(failingProvider.respond("test", context), /provider offline/);
  await testGeminiEndpoint(root, outdir);
  console.log("Assistant product/search tests passed");
}
