import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export async function testOrderTradeInSystem(projectRoot, bundle, outdir) {
  const workflowOut = path.join(outdir, "orderWorkflow.mjs");
  await bundle("src/orders/orderWorkflow.ts", workflowOut);
  const workflow = await import(pathToFileURL(workflowOut).href);

  const ordersOut = path.join(outdir, "orders-v2.mjs");
  await bundle("src/utils/orders.ts", ordersOut);
  const ordersMod = await import(pathToFileURL(ordersOut).href);

  const typesOut = path.join(outdir, "orderTypes-v2.mjs");
  await bundle("src/types/order.ts", typesOut);
  const typesMod = await import(pathToFileURL(typesOut).href);

  const sampleCartItem = {
    product: {
      id: "iphone-16-pro-max-256",
      slug: "iphone-16-pro-max",
      name: "iPhone 16 Pro Max",
      category: "iPhones",
      condition: "Brand New",
      price: 18500,
      stockStatus: "In Stock",
      stockQuantity: 4,
      images: [{ src: "/products/iphone.png", alt: "iPhone 16 Pro Max" }],
    },
    storage: "256GB",
    color: "Desert Titanium",
    quantity: 1,
  };

  const baseCustomer = {
    fullName: "Kofi Boateng",
    phone: "0244123456",
    whatsapp: "0244123456",
    email: "kofi@example.com",
    fulfilmentType: "delivery",
    region: "Greater Accra",
    city: "East Legon",
    deliveryAddress: "14 Boundary Road",
    preferredPaymentMethod: "Mobile Money on Confirmation",
  };

  // =========================================================================
  // SCENARIO A: Normal purchase without trade-in
  // =========================================================================
  const regularOrder = ordersMod.buildOrderRequestPayload([sampleCartItem], baseCustomer, "BSG-261215-AA01");
  assert.equal(regularOrder.orderType, "regular", "Scenario A: regular order defaults to orderType=regular");
  assert.equal(regularOrder.approvedTradeInCredit, 0, "Scenario A: regular order has 0 trade-in credit");
  assert.equal(regularOrder.total, 18500, "Scenario A: regular order total matches subtotal");
  assert.equal(regularOrder.paymentStatus, "Unpaid", "Scenario A: new order starts Unpaid");
  const regularInput = ordersMod.buildOrderSubmissionInput([sampleCartItem], baseCustomer, "sub-token-0001");
  assert.equal(regularInput.tradeIn, null, "Scenario A: regular submission omits trade-in");

  // =========================================================================
  // SCENARIO B: Purchase with physical trade-in request (NO compulsory photos)
  // =========================================================================
  const validDraft = {
    ...workflow.createDefaultTradeInDraft(),
    enabled: true,
    deviceCategory: "iPhone",
    deviceBrand: "Apple",
    deviceModel: "iPhone 14 Pro",
    deviceStorage: "256GB",
    deviceColour: "Deep Purple",
    declaredOverallCondition: "Good",
    declaredScreenCondition: "Clean, light micro-scratches",
    declaredBodyCondition: "Minor wear around rails",
    declaredAccessories: ["Original Box", "Cable"],
    inspectionArrangement: "store_visit",
    customerDeclarationAccepted: true,
  };
  assert.deepEqual(
    workflow.validateCheckoutTradeInDraft(validDraft),
    {},
    "Scenario B: trade-in form passes validation cleanly with NO photo uploads"
  );

  const missingDeclarationErrors = workflow.validateCheckoutTradeInDraft({
    ...validDraft,
    customerDeclarationAccepted: false,
  });
  assert.ok(
    missingDeclarationErrors.customerDeclarationAccepted,
    "Scenario B: trade-in requires explicit physical inspection & ownership declaration"
  );

  const passwordLeakErrors = workflow.validateCheckoutTradeInDraft({
    ...validDraft,
    declaredKnownFaults: "Apple ID password: MySecretPassword123",
  });
  assert.ok(
    passwordLeakErrors.declaredKnownFaults,
    "Scenario B: trade-in blocks customers from typing Apple ID / Google passwords"
  );

  const tradeInOrder = ordersMod.buildOrderRequestPayload(
    [sampleCartItem],
    baseCustomer,
    "BSG-261215-TI01",
    0,
    null,
    validDraft
  );
  assert.equal(tradeInOrder.orderType, "trade_in", "Scenario B: orderType set to trade_in");
  assert.equal(tradeInOrder.approvedTradeInCredit, 0, "Scenario B: zero credit deducted at checkout");
  assert.equal(tradeInOrder.total, 18500, "Scenario B: full order total preserved pending physical inspection");

  // =========================================================================
  // SCENARIO C: Physical inspection & final valuation offer guards
  // =========================================================================
  assert.equal(typesMod.TRADE_IN_STATUSES.length, 15, "All 15 controlled trade-in statuses are defined");
  const uninspectedTradeIn = {
    id: "ti-1",
    tradeInReference: "BSG-TI-261215-0001",
    status: "Inspection Scheduled",
    deviceCategory: "iPhone",
    deviceBrand: "Apple",
    deviceModel: "iPhone 14 Pro",
    declaredOverallCondition: "Good",
    declaredScreenCondition: "Clean",
    declaredBodyCondition: "Light wear",
    declaredPowersOn: true,
    declaredTouchscreenWorks: true,
    declaredCamerasWork: true,
    declaredSpeakersButtonsWork: true,
    declaredChargingPortWorks: true,
    declaredRepaired: false,
    declaredWaterDamage: false,
    declaredAccessories: ["Original Box"],
    inspectionArrangement: "store_visit",
    inspectionLocation: "Dome Pillar 2, No Visa, Accra",
    creditAppliedAmount: 0,
  };

  assert.equal(
    workflow.canSendTradeInOffer(uninspectedTradeIn, 5500, 18500).allowed,
    false,
    "Scenario C: cannot send final offer before physical inspection is completed"
  );

  const inspectedTradeIn = {
    ...uninspectedTradeIn,
    status: "Inspection Completed",
    verifiedModel: "Apple iPhone 14 Pro",
    verifiedStorage: "256GB",
    verifiedOverallCondition: "Good",
    verifiedFindMyOff: true,
    verifiedActivationLockClear: true,
    inspectedAt: new Date().toISOString(),
    internalInspectionNotes: "PRIVATE MARGIN NOTE: resell at 7800 GHS",
  };

  assert.equal(
    workflow.canSendTradeInOffer(inspectedTradeIn, 19500, 18500).allowed,
    false,
    "Scenario C: blocks trade-in offer exceeding gross order total (no auto cash payout in v1)"
  );
  assert.equal(
    workflow.canSendTradeInOffer(inspectedTradeIn, 5500, 18500).allowed,
    true,
    "Scenario C: valid post-inspection offer <= gross total is permitted"
  );

  // =========================================================================
  // SCENARIO D & G: Customer accepts -> Handover -> Credit Applied (NEVER auto-Paid!)
  // =========================================================================
  const offerSentTradeIn = {
    ...inspectedTradeIn,
    status: "Offer Sent",
    finalOfferAmount: 5500,
    offerSentAt: new Date().toISOString(),
  };
  assert.equal(workflow.canCustomerRespondToOffer(offerSentTradeIn), true, "Scenario D: customer can respond to open offer");
  assert.equal(
    workflow.canRecordHandover(offerSentTradeIn).allowed,
    false,
    "Scenario D: handover blocked before customer acceptance"
  );

  const acceptedTradeIn = {
    ...offerSentTradeIn,
    status: "Awaiting Device Handover",
    customerDecision: "accepted",
    customerDecisionAt: new Date().toISOString(),
  };
  assert.equal(workflow.canRecordHandover(acceptedTradeIn).allowed, true, "Scenario D: handover allowed after customer accepts");
  assert.equal(
    workflow.canApplyTradeInCredit(acceptedTradeIn).allowed,
    false,
    "Scenario D: credit cannot be applied before physical handover is confirmed"
  );

  const deviceReceivedTradeIn = {
    ...acceptedTradeIn,
    status: "Device Received",
    handoverReference: "BSG-HO-261215-99AA",
    handoverReceivedAt: new Date().toISOString(),
    handoverReceivedBy: "Richard",
  };
  assert.equal(
    workflow.canApplyTradeInCredit(deviceReceivedTradeIn).allowed,
    true,
    "Scenario D: credit allowed after acceptance + confirmed physical handover"
  );

  // Accounting formula check: Product Subtotal (18500) - Promo (500) + Delivery (100) - Approved Credit (5500) = 12600
  // Paid = 0 (MoMo still unconfirmed -> Scenario G!) -> Outstanding Balance = 12600
  const finAfterCredit = workflow.computeOrderFinancials({
    subtotal: 18500,
    discountAmount: 500,
    deliveryFee: 100,
    approvedTradeInCredit: 5500,
    amountPaid: 0,
  });
  assert.equal(finAfterCredit.finalOrderAmount, 12600, "Scenario D: final order amount equals Subtotal - Promo + Delivery - Credit");
  assert.equal(finAfterCredit.outstandingBalance, 12600, "Scenario G: remaining balance stays 12,600 when MoMo payment is unconfirmed");

  // Even when a partial MoMo deposit of 6,000 is confirmed, outstanding balance is exact and never negative
  const finPartialPaid = workflow.computeOrderFinancials({
    subtotal: 18500,
    discountAmount: 500,
    deliveryFee: 100,
    approvedTradeInCredit: 5500,
    amountPaid: 6000,
  });
  assert.equal(finPartialPaid.outstandingBalance, 6600, "Scenario G: partial payment deducts accurately");

  // Never negative balance even if credit/paid exceeds total
  const finClamped = workflow.computeOrderFinancials({
    subtotal: 5000,
    discountAmount: 0,
    deliveryFee: 0,
    approvedTradeInCredit: 9000,
    amountPaid: 2000,
  });
  assert.equal(finClamped.approvedTradeInCredit, 5000, "Accounting caps approved credit at gross order total");
  assert.equal(finClamped.finalOrderAmount, 0, "Accounting never produces negative final order amount");
  assert.equal(finClamped.outstandingBalance, 0, "Accounting never produces negative outstanding balance");

  // =========================================================================
  // SCENARIO E: Customer declines final trade-in offer
  // =========================================================================
  const declinedTradeIn = {
    ...offerSentTradeIn,
    status: "Declined",
    customerDecision: "declined",
    creditAppliedAmount: 0,
  };
  assert.equal(workflow.canRecordHandover(declinedTradeIn).allowed, false, "Scenario E: declined offer cannot proceed to handover");
  assert.equal(workflow.canApplyTradeInCredit(declinedTradeIn).allowed, false, "Scenario E: declined offer cannot apply credit");
  const finDeclined = workflow.computeOrderFinancials({
    subtotal: 18500,
    discountAmount: 0,
    deliveryFee: 100,
    approvedTradeInCredit: 0,
    amountPaid: 0,
  });
  assert.equal(finDeclined.finalOrderAmount, 18600, "Scenario E: original order total remains payable without trade-in");

  // =========================================================================
  // SCENARIO F & L: Discrepancy visibility + STRICT private data isolation
  // =========================================================================
  const fullSensitiveOrder = {
    ...tradeInOrder,
    id: "ord-sec-1",
    status: "Out for Delivery",
    adminNote: "TOP SECRET ADMIN NOTE: verify MoMo ID before release",
    rider: {
      name: "Samuel Osei",
      phone: "055 222 3344",
      deliveryNote: "Red Honda bike",
      assignedAt: new Date().toISOString(),
      assignedBy: "admin@buyandsellgh.com",
    },
    tradeIn: {
      ...inspectedTradeIn,
      conditionDiscrepancies: "Back glass hairline crack observed during Dome inspection",
      internalInspectionNotes: "PRIVATE RESALE MARGIN 1800 GHS",
      inspectorUserId: "uid-admin-123",
    },
    activityEvents: [
      {
        id: "ev-1",
        eventType: "order_created",
        title: "Order Received",
        description: "Order logged",
        actorType: "customer",
        actorName: "Kofi Boateng",
        visibleToCustomer: true,
        createdAt: "2026-12-15T09:00:00Z",
      },
      {
        id: "ev-2",
        eventType: "admin_note_updated",
        title: "Internal Staff Note Updated",
        description: "Secret internal staff discussion",
        actorType: "admin",
        actorName: "boss@buyandsellgh.com",
        actorId: "uid-admin-123",
        visibleToCustomer: false,
        createdAt: "2026-12-15T09:05:00Z",
      },
    ],
  };

  const sanitized = workflow.sanitizeOrderForCustomer(fullSensitiveOrder);
  assert.equal(sanitized.adminNote, "", "Scenario L: adminNote is strictly stripped from customer payload");
  assert.equal(
    sanitized.tradeIn.internalInspectionNotes,
    null,
    "Scenario L: internalInspectionNotes strictly stripped from customer payload"
  );
  assert.equal(
    sanitized.tradeIn.conditionDiscrepancies,
    "Back glass hairline crack observed during Dome inspection",
    "Scenario F: customer-facing condition discrepancies remain visible"
  );
  assert.equal(
    sanitized.activityEvents.length,
    1,
    "Scenario L: non-customer-visible internal events strictly excluded"
  );

  // =========================================================================
  // SCENARIO H: Delivery order rider assignment & visibility timing
  // =========================================================================
  assert.equal(
    workflow.shouldExposeRiderToCustomer({ ...fullSensitiveOrder, status: "Processing" }),
    false,
    "Scenario H: rider is hidden before dispatch stage"
  );
  assert.equal(
    workflow.shouldExposeRiderToCustomer({ ...fullSensitiveOrder, status: "Preparing for Dispatch" }),
    true,
    "Scenario H: rider is visible during Preparing for Dispatch"
  );
  assert.equal(
    workflow.shouldExposeRiderToCustomer({ ...fullSensitiveOrder, status: "Out for Delivery" }),
    true,
    "Scenario H: rider is visible during Out for Delivery"
  );
  assert.equal(workflow.riderCallHref("055 222 3344"), "tel:+233552223344", "Scenario H: Call Rider generates tel:+233 link");
  assert.ok(
    workflow.riderWhatsAppUrl("055 222 3344", "BSG-261215-TI01", "Kofi").startsWith("https://wa.me/233552223344?text="),
    "Scenario H: WhatsApp Rider generates wa.me link"
  );

  // =========================================================================
  // SCENARIO I: Pickup order NEVER shows rider & uses Pickup timeline stages
  // =========================================================================
  const pickupOrder = {
    ...fullSensitiveOrder,
    customer: { ...baseCustomer, fulfilmentType: "pickup" },
    status: "Ready for Pickup",
  };
  assert.equal(
    workflow.shouldExposeRiderToCustomer(pickupOrder),
    false,
    "Scenario I: store pickup order NEVER exposes a delivery rider"
  );
  assert.equal(
    workflow.sanitizeOrderForCustomer(pickupOrder).rider,
    null,
    "Scenario I: sanitized pickup order sets rider to null"
  );
  const pickupSteps = workflow.getOrderFulfilmentProgressSteps(pickupOrder);
  assert.equal(pickupSteps.length, 5, "Scenario I: pickup order has 5 pickup stages");
  assert.ok(
    pickupSteps.some((s) => s.label === "Ready for Pickup") && pickupSteps.some((s) => s.label === "Collected"),
    "Scenario I: pickup timeline uses Ready for Pickup & Collected"
  );
  assert.ok(
    !pickupSteps.some((s) => s.label === "Out for Delivery"),
    "Scenario I: pickup timeline never displays Out for Delivery"
  );

  // =========================================================================
  // SCENARIO J & K: No automatic WhatsApp redirect + refresh/duplicate safety
  // =========================================================================
  const buyJourneySrc = await readFile(path.join(projectRoot, "src/context/BuyJourneyContext.tsx"), "utf8");
  assert.ok(
    !buyJourneySrc.includes("window.open("),
    "Scenario J: BuyJourneyContext must NEVER call window.open to auto-redirect customers to WhatsApp"
  );
  assert.ok(
    buyJourneySrc.includes("clearCart()") && buyJourneySrc.includes("submissionToken.current = generateSubmissionToken()"),
    "Scenario K: BuyJourneyContext clears cart and rotates submissionToken to prevent duplicate orders"
  );

  const orderSuccessSrc = await readFile(path.join(projectRoot, "src/pages/OrderSuccessPage.tsx"), "utf8");
  assert.ok(
    orderSuccessSrc.includes("View My Order") && orderSuccessSrc.includes("Message on WhatsApp (Optional)"),
    "Scenario J: OrderSuccessPage features View My Order primary CTA and optional manual WhatsApp button"
  );

  // =========================================================================
  // SCENARIO M: Admin Operational Filters & Next Action Advisor
  // =========================================================================
  assert.equal(workflow.ADMIN_OPERATIONAL_FILTERS.length, 12, "Scenario M: all 12 operational queue filters defined");
  const nextInspect = workflow.getOrderNextAction({
    ...tradeInOrder,
    tradeIn: uninspectedTradeIn,
  });
  assert.equal(nextInspect.label, "Complete Physical Inspection", "Scenario M: next action guides admin to complete inspection");
  const nextHandover = workflow.getOrderNextAction({
    ...tradeInOrder,
    tradeIn: acceptedTradeIn,
  });
  assert.equal(nextHandover.label, "Record Device Handover", "Scenario M: next action guides admin to record handover");

  // =========================================================================
  // SCENARIO N: Legacy Order Backward Compatibility & Migration 031 Safety
  // =========================================================================
  const legacyOrder = {
    id: "legacy-ord-01",
    referenceNumber: "BSG-250101-OLD1",
    customer: {
      fullName: "Ama Serwaa",
      phone: "0240111222",
      whatsapp: "0240111222",
      fulfilmentType: "pickup",
      preferredPaymentMethod: "Pay on Pickup",
    },
    items: [
      {
        productId: "p1",
        productSlug: "airpods-4",
        productName: "AirPods 4",
        productImage: "",
        storage: "Standard",
        colour: "White",
        condition: "Brand New",
        quantity: 1,
        unitPrice: 2400,
        lineTotal: 2400,
      },
    ],
    subtotal: 2400,
    deliveryFee: null,
    total: 2400,
    paymentStatus: "Paid",
    status: "Delivered",
    adminNote: "",
    createdAt: "2025-01-01T10:00:00Z",
  };
  const legacyFin = workflow.resolveOrderFinancials(legacyOrder);
  assert.equal(legacyFin.finalOrderAmount, 2400, "Scenario N: legacy order computes total cleanly");
  assert.equal(legacyFin.amountPaid, 2400, "Scenario N: legacy Paid order resolves amountPaid without NaN");
  assert.equal(legacyFin.outstandingBalance, 0, "Scenario N: legacy Paid order has 0 outstanding balance");
  assert.equal(workflow.shouldExposeRiderToCustomer(legacyOrder), false, "Scenario N: legacy pickup order exposes no rider");

  // Verify Migration 031 & Rollback 031 SQL integrity & security policies
  const migration031 = await readFile(
    path.join(projectRoot, "supabase/migrations/031_order_management_trade_in_and_tracking.sql"),
    "utf8"
  );
  assert.match(migration031, /CREATE TABLE IF NOT EXISTS public\.order_trade_ins/i, "Migration 031 creates order_trade_ins");
  assert.match(migration031, /CREATE TABLE IF NOT EXISTS public\.order_activity_events/i, "Migration 031 creates order_activity_events");
  assert.match(migration031, /extensions\.digest\(tracking_token,\s*'sha256'\)/i, "Migration 031 verifies customer tracking token using SHA-256 digest");
  assert.match(migration031, /IF NOT public\.is_admin\(\) THEN/i, "Migration 031 enforces AAL2 public.is_admin() on admin RPCs");
  assert.match(migration031, /NEVER auto-mark payment_status as 'Paid'/i, "Migration 031 explicitly preserves payment status when applying trade-in credit");
  assert.ok(!/DROP TABLE\s+public\.orders/i.test(migration031), "Migration 031 is strictly additive and never drops public.orders");

  const rollback031 = await readFile(
    path.join(projectRoot, "supabase/migrations/rollback_031_order_management_trade_in_and_tracking.sql"),
    "utf8"
  );
  assert.match(rollback031, /DROP TABLE IF EXISTS public\.order_trade_ins/i, "Rollback 031 cleanly reverses additive tables");

  console.log("Order management, physical trade-in, accounting, rider & tracking security tests (Scenarios A–N) passed!");
}
