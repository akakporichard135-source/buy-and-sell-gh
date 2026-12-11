import type { EditorialImage, EditorialTone } from "./editorialStories";

export interface EditorialFinishAngle {
  label: string;
  src: string;
  alt: string;
}

export interface EditorialFinishOption {
  name: string;
  swatchHex: string;
  swatchAccentHex?: string;
  description?: string;
  image: string;
  alt: string;
  gallery?: EditorialFinishAngle[];
  /** Optional size-specific image overrides (e.g. 11-inch vs 13-inch iPad Air / 13-inch vs 15-inch MacBook Air) */
  sizeImages?: Record<string, { src: string; alt: string }>;
  /** Exact color query parameter appended to buyPath (e.g. ?color=Sky%20Blue) */
  buyQueryColor?: string;
}

export interface EditorialFinishShowcase {
  eyebrow: string;
  title: string;
  subtitle?: string;
  tone?: EditorialTone;
  sizeOptions?: string[];
  buyPathOverride?: string;
  buyLabelPrefix?: string;
  finishes: EditorialFinishOption[];
}

export interface EditorialFeatureTab {
  id: string;
  label: string;
  eyebrow?: string;
  title: string;
  copy: string;
  metric?: { value: string; label: string };
  pills?: string[];
  image: EditorialImage;
  tone?: EditorialTone;
}

export interface EditorialFeatureTabGroup {
  eyebrow: string;
  title: string;
  subtitle?: string;
  tone?: EditorialTone;
  tabs: EditorialFeatureTab[];
}

export interface EditorialComparisonColumn {
  slug: string;
  name: string;
  badge?: string;
  tagline: string;
  image: string;
  alt: string;
  fallbackPriceText?: string;
  buyPath: string;
  learnMorePath?: string;
  specs: Array<{ label: string; value: string }>;
}

export interface EditorialComparisonMatrix {
  eyebrow: string;
  title: string;
  subtitle?: string;
  columns: EditorialComparisonColumn[];
}

export interface EditorialCuratedItem {
  productSlug: string;
  categoryId?: string;
  eyebrow?: string;
  customTitle?: string;
  customDescription?: string;
  fallbackImage?: string;
  buyPath?: string;
  learnMorePath?: string;
}

export interface EditorialCuratedShelf {
  eyebrow: string;
  title: string;
  subtitle?: string;
  ctaLabel?: string;
  ctaPath?: string;
  /** Optional filter tabs (e.g., interactive gift discovery on Gifts They Will Love) */
  categories?: Array<{ id: string; label: string }>;
  items: EditorialCuratedItem[];
}

export interface LearnMoreInteractiveExperience {
  finishShowcase?: EditorialFinishShowcase;
  featureTabs?: EditorialFeatureTabGroup;
  comparison?: EditorialComparisonMatrix;
  curatedShowcase?: EditorialCuratedShelf;
}

/**
 * Product-specific interactive modules for each Learn More destination.
 * Merged cleanly at render time so every Learn More page has unique interactive
 * storytelling (finish/size switchers, feature tabs, live GH₵ comparison grids,
 * and curated live shopping shelves) while preserving all Admin CMS hero/chapter overrides.
 */
export const learnMoreInteractiveExperiences: Record<string, LearnMoreInteractiveExperience> = {
  // 1. iPhone Lineup (/learn-more/iphone)
  iphone: {
    finishShowcase: {
      eyebrow: "TAKE A CLOSER LOOK",
      title: "Explore flagship iPhone 18 Pro finishes.",
      subtitle: "Select a finish to preview studio and camera angles, then jump straight into configuring your iPhone.",
      tone: "light",
      buyPathOverride: "/shop/buy-iphone/iphone-18-pro",
      buyLabelPrefix: "Configure iPhone 18 Pro in",
      finishes: [
        {
          name: "Deep Burgundy",
          swatchHex: "#5a1f2c",
          description: "Rich anodized flagship titanium paired with our Pro Fusion camera plateau.",
          image: "/products/colors/iphone-18-pro/deep-burgundy-studio.jpg",
          alt: "iPhone 18 Pro in Deep Burgundy",
          gallery: [
            { label: "Studio View", src: "/products/colors/iphone-18-pro/deep-burgundy-studio.jpg", alt: "iPhone 18 Pro Deep Burgundy studio" },
            { label: "Pro Camera Detail", src: "/products/colors/iphone-18-pro/deep-burgundy-camera.jpg", alt: "iPhone 18 Pro Deep Burgundy camera" },
          ],
          buyQueryColor: "Deep Burgundy",
        },
        {
          name: "Space Black",
          swatchHex: "#1e1f22",
          description: "Precision-blasted matte black titanium engineered for timeless everyday grip.",
          image: "/products/colors/iphone-18-pro/space-black-studio.jpg",
          alt: "iPhone 18 Pro in Space Black",
          gallery: [
            { label: "Studio View", src: "/products/colors/iphone-18-pro/space-black-studio.jpg", alt: "iPhone 18 Pro Space Black studio" },
            { label: "Pro Camera Detail", src: "/products/colors/iphone-18-pro/space-black-camera.jpg", alt: "iPhone 18 Pro Space Black camera" },
          ],
          buyQueryColor: "Space Black",
        },
        {
          name: "Natural Titanium",
          swatchHex: "#b8b4ad",
          description: "Warm raw titanium shimmer showcasing the brushed aerospace chassis.",
          image: "/products/colors/iphone-18-pro/natural-titanium-studio.jpg",
          alt: "iPhone 18 Pro in Natural Titanium",
          gallery: [
            { label: "Studio View", src: "/products/colors/iphone-18-pro/natural-titanium-studio.jpg", alt: "iPhone 18 Pro Natural Titanium studio" },
            { label: "Pro Camera Detail", src: "/products/colors/iphone-18-pro/natural-titanium-camera.jpg", alt: "iPhone 18 Pro Natural Titanium camera" },
          ],
          buyQueryColor: "Natural Titanium",
        },
        {
          name: "Light Blue",
          swatchHex: "#b8c9d9",
          description: "Cool glacier metallic finish that catches daylight cleanly across the frame.",
          image: "/products/colors/iphone-18-pro/light-blue-studio.jpg",
          alt: "iPhone 18 Pro in Light Blue",
          gallery: [
            { label: "Studio View", src: "/products/colors/iphone-18-pro/light-blue-studio.jpg", alt: "iPhone 18 Pro Light Blue studio" },
            { label: "Pro Camera Detail", src: "/products/colors/iphone-18-pro/light-blue-camera.jpg", alt: "iPhone 18 Pro Light Blue camera" },
          ],
          buyQueryColor: "Light Blue",
        },
      ],
    },
    featureTabs: {
      eyebrow: "BUILT TO WORK TOGETHER",
      title: "Every reason to upgrade to iPhone.",
      subtitle: "Explore photography, ecosystem continuity, and Ghana-ready local support.",
      tone: "light",
      tabs: [
        {
          id: "cameras",
          label: "Pro Cameras",
          eyebrow: "OPTICAL EXCELLENCE",
          title: "48MP Fusion sensors built for day and night.",
          copy: "Capture crisp low-light portraits, ultra-wide architectural shots, and 4K Dolby Vision video with optical image stabilization across the modern iPhone family.",
          metric: { value: "48MP", label: "Fusion Camera System" },
          pills: ["Night Mode", "4K Video", "Photonic Engine", "Action Mode"],
          image: { src: "/products/story/iphone-18-pro-education-camera.jpg", alt: "iPhone Pro Fusion camera detail" },
        },
        {
          id: "ecosystem",
          label: "iPhone + Mac",
          eyebrow: "CONTINUITY",
          title: "Copy on iPhone. Paste straight into Mac.",
          copy: "Answer calls on Mac, mirror your iPhone screen directly on macOS, and share full-resolution photos in seconds via AirDrop — all set up cleanly by our Accra team.",
          metric: { value: "Instant", label: "AirDrop & iPhone Mirroring" },
          pills: ["Universal Clipboard", "iPhone Mirroring", "AirDrop", "Find My"],
          image: { src: "/products/iphone-redesign/eco-iphone-mac.webp", alt: "iPhone paired seamlessly beside MacBook" },
        },
        {
          id: "watch-audio",
          label: "Watch & AirPods",
          eyebrow: "ECOSYSTEM SYNC",
          title: "Frame group photos from your wrist. Switch audio effortlessly.",
          copy: "Use Apple Watch as your live Camera Remote viewfinder and enjoy one-tap pairing with AirPods Pro 3 as audio follows you from calls to music automatically.",
          metric: { value: "1-Tap", label: "Seamless Apple Pairing" },
          pills: ["Camera Remote", "Adaptive Audio", "Precision Finding", "Health Sync"],
          image: { src: "/products/iphone-redesign/eco-iphone-watch.webp", alt: "iPhone synced with Apple Watch Camera Remote" },
        },
      ],
    },
    comparison: {
      eyebrow: "COMPARE THE LINEUP",
      title: "Which iPhone is right for you?",
      subtitle: "Compare models side by side with live Ghana Cedi pricing from Buy & Sell GH.",
      columns: [
        {
          slug: "iphone-duo",
          name: "iPhone Duo",
          badge: "Foldable",
          tagline: "Pocketable phone that unfolds into a dual-screen canvas.",
          image: "/products/iphone-redesign/hero-iphone-duo-clean.png",
          alt: "iPhone Duo foldable smartphone",
          fallbackPriceText: "From GH₵ 28,000",
          buyPath: "/shop/buy-iphone/iphone-duo",
          learnMorePath: "/iphone/iphone-duo",
          specs: [
            { label: "Display", value: "Dual-canvas foldable Super Retina XDR" },
            { label: "Chip", value: "A20 Pro architecture" },
            { label: "Camera", value: "48MP Pro Fusion Dual-Mode" },
            { label: "Ideal For", value: "Multitasking & widescreen mobility" },
          ],
        },
        {
          slug: "iphone-18-pro",
          name: "iPhone 18 Pro",
          badge: "Flagship",
          tagline: "Ultimate titanium performance, optics, and battery endurance.",
          image: "/products/iphone-redesign/lineup-iphone-18-pro.webp",
          alt: "iPhone 18 Pro in deep burgundy",
          fallbackPriceText: "From GH₵ 20,500",
          buyPath: "/shop/buy-iphone/iphone-18-pro",
          learnMorePath: "/iphone/iphone-18-pro",
          specs: [
            { label: "Display", value: "6.3″ / 6.9″ Super Retina XDR · 120Hz" },
            { label: "Chip", value: "A20 Pro chip" },
            { label: "Camera", value: "Triple 48MP Pro Fusion + 5x Telephoto" },
            { label: "Ideal For", value: "Pro photography, video & power users" },
          ],
        },
        {
          slug: "iphone-air",
          name: "iPhone Air",
          badge: "Ultra-Thin",
          tagline: "Featherlight thinness with flagship power in your pocket.",
          image: "/products/iphone-redesign/lineup-iphone-air.webp",
          alt: "iPhone Air slim profile",
          fallbackPriceText: "From GH₵ 17,500",
          buyPath: "/shop/buy-iphone/iphone-air",
          learnMorePath: "/iphone/iphone-air",
          specs: [
            { label: "Display", value: "6.6″ Super Retina XDR · Always-On" },
            { label: "Chip", value: "A19 Pro chip" },
            { label: "Camera", value: "48MP Fusion Main + Center Stage Front" },
            { label: "Ideal For", value: "Minimalist slim carry & everyday speed" },
          ],
        },
        {
          slug: "iphone-17",
          name: "iPhone 17",
          badge: "Everyday Favorite",
          tagline: "Superb everyday display, dual 48MP cameras, and all-day battery.",
          image: "/products/iphone-redesign/lineup-iphone-17.webp",
          alt: "iPhone 17 studio finish",
          fallbackPriceText: "From GH₵ 15,500",
          buyPath: "/shop/buy-iphone/iphone-17",
          learnMorePath: "/iphone/iphone-17",
          specs: [
            { label: "Display", value: "6.3″ Super Retina XDR · 120Hz" },
            { label: "Chip", value: "A19 chip" },
            { label: "Camera", value: "48MP Dual Fusion Main & Ultra Wide" },
            { label: "Ideal For", value: "Balanced flagship value for daily life" },
          ],
        },
      ],
    },
    curatedShowcase: {
      eyebrow: "IPHONE ESSENTIALS",
      title: "Complete your iPhone setup on day one.",
      subtitle: "Verified accessories ready for Dome Pillar 2 pickup or same-day Accra delivery.",
      ctaLabel: "Shop all Accessories",
      ctaPath: "/accessories",
      items: [
        {
          productSlug: "apple-magsafe-iphone-case",
          eyebrow: "Protection",
          fallbackImage: "/products/iphone-redesign/essentials-magsafe-cases-clean.png",
        },
        {
          productSlug: "apple-20w-usb-c-power-adapter",
          eyebrow: "Ghana UK 3-Pin Fast Charge",
          fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png",
        },
        {
          productSlug: "apple-magsafe-charger",
          eyebrow: "Wireless Power",
          fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png",
        },
        {
          productSlug: "airpods-pro-3",
          eyebrow: "Audio Companion",
          fallbackImage: "/products/story/airpods-pro-3-case-studio.jpg",
        },
      ],
    },
  },

  // 2. MacBook Neo / Mac New (/mac/macbook-neo)
  "macbook-neo": {
    finishShowcase: {
      eyebrow: "FOUR EXPRESSIVE FINISHES",
      title: "Pick your Neo. Color-matched down to the keys.",
      subtitle: "Explore all four recycled aluminum finishes across open, keyboard, and studio views.",
      tone: "light",
      buyPathOverride: "/shop/buy-mac/macbook-neo",
      buyLabelPrefix: "Buy MacBook Neo in",
      finishes: [
        {
          name: "Indigo",
          swatchHex: "#3b4c7a",
          description: "Deep expressive indigo aluminum paired with a refined matching keyboard deck.",
          image: "/products/colors/macbook-neo/indigo-open.webp",
          alt: "MacBook Neo in Indigo open view",
          gallery: [
            { label: "Open View", src: "/products/colors/macbook-neo/indigo-open.webp", alt: "MacBook Neo Indigo open" },
            { label: "Keyboard Deck", src: "/products/colors/macbook-neo/indigo-keyboard.webp", alt: "MacBook Neo Indigo keyboard" },
            { label: "Studio Profile", src: "/products/colors/macbook-neo/indigo-studio.jpg", alt: "MacBook Neo Indigo studio" },
          ],
          buyQueryColor: "Indigo",
        },
        {
          name: "Blush",
          swatchHex: "#e6b8c4",
          description: "Soft rose-blush anodized finish with warm tone-matched keycaps.",
          image: "/products/colors/macbook-neo/blush-open.webp",
          alt: "MacBook Neo in Blush open view",
          gallery: [
            { label: "Open View", src: "/products/colors/macbook-neo/blush-open.webp", alt: "MacBook Neo Blush open" },
            { label: "Keyboard Deck", src: "/products/colors/macbook-neo/blush-keyboard.webp", alt: "MacBook Neo Blush keyboard" },
            { label: "Studio Profile", src: "/products/colors/macbook-neo/blush-studio.jpg", alt: "MacBook Neo Blush studio" },
          ],
          buyQueryColor: "Blush",
        },
        {
          name: "Citrus",
          swatchHex: "#e8cb68",
          description: "Sunlit golden-citrus warmth built to stand out from campus to studio.",
          image: "/products/colors/macbook-neo/citrus-open.webp",
          alt: "MacBook Neo in Citrus open view",
          gallery: [
            { label: "Open View", src: "/products/colors/macbook-neo/citrus-open.webp", alt: "MacBook Neo Citrus open" },
            { label: "Keyboard Deck", src: "/products/colors/macbook-neo/citrus-keyboard.webp", alt: "MacBook Neo Citrus keyboard" },
            { label: "Studio Profile", src: "/products/colors/macbook-neo/citrus-studio.jpg", alt: "MacBook Neo Citrus studio" },
          ],
          buyQueryColor: "Citrus",
        },
        {
          name: "Silver",
          swatchHex: "#d8dade",
          description: "Classic crisp Apple aluminum for a clean, minimal everyday workspace.",
          image: "/products/colors/macbook-neo/silver-open.jpg",
          alt: "MacBook Neo in Silver open view",
          gallery: [
            { label: "Open View", src: "/products/colors/macbook-neo/silver-open.jpg", alt: "MacBook Neo Silver open" },
            { label: "Keyboard Deck", src: "/products/colors/macbook-neo/silver-keyboard.jpg", alt: "MacBook Neo Silver keyboard" },
            { label: "Studio Profile", src: "/products/colors/macbook-neo/silver-studio.jpg", alt: "MacBook Neo Silver studio" },
          ],
          buyQueryColor: "Silver",
        },
      ],
    },
    featureTabs: {
      eyebrow: "DESIGNED FOR EVERYDAY BRILLIANCE",
      title: "Why MacBook Neo is the welcoming Mac.",
      subtitle: "Explore how Neo handles university study, daily business work, and iPhone continuity.",
      tone: "light",
      tabs: [
        {
          id: "neo-students",
          label: "Campus & Work",
          eyebrow: "ALL-DAY PORTABILITY",
          title: "Light in your backpack. Ready for every lecture.",
          copy: "Open the lid for instant wake, cruise through web research, Microsoft Office, Google Docs, and Keynote, and enjoy quiet fanless efficiency without lugging a heavy charger.",
          metric: { value: "A18 Pro", label: "Fast, Cool Efficiency" },
          pills: ["Instant Wake", "Fanless Quiet", "Recycled Aluminum", "All-Day Stamina"],
          image: { src: "/products/colors/macbook-neo/blush-keyboard.webp", alt: "MacBook Neo keyboard deck in Blush" },
        },
        {
          id: "neo-iphone",
          label: "Mac + iPhone",
          eyebrow: "SEAMLESS CONTINUITY",
          title: "Your iPhone and MacBook Neo finish each other's work.",
          copy: "Copy notes or photos on iPhone and paste straight into documents on MacBook Neo, mirror your phone screen during study sessions, and share files instantly with AirDrop.",
          metric: { value: "100%", label: "iCloud & AirDrop Sync" },
          pills: ["iPhone Mirroring", "Universal Clipboard", "AirDrop", "Messages & Calls"],
          image: { src: "/products/mac-redesign/eco-mac-iphone.webp", alt: "MacBook paired with iPhone Continuity" },
        },
        {
          id: "neo-switch",
          label: "Easy Switch",
          eyebrow: "NEW TO MAC",
          title: "Move from Windows smoothly with Migration Assistant.",
          copy: "Bring over your documents, browser bookmarks, photos, and contacts effortlessly — plus our Dome Pillar 2 showroom specialists can help with first-day setup.",
          metric: { value: "Guided", label: "Accra Showroom Setup" },
          pills: ["Migration Assistant", "Microsoft 365 Ready", "Built-In Security", "Touch ID / Lock Key"],
          image: { src: "/products/mac-redesign/switch-mac-does-that.webp", alt: "Switching effortlessly to Mac" },
        },
      ],
    },
    comparison: {
      eyebrow: "COMPARE MAC LAPTOPS",
      title: "Find your ideal Mac in Ghana.",
      subtitle: "Compare MacBook Neo against MacBook Air and MacBook Pro with live Buy & Sell GH pricing.",
      columns: [
        {
          slug: "macbook-neo",
          name: "MacBook Neo",
          badge: "Best Everyday Value",
          tagline: "Vibrant 4-color Mac built for students and everyday productivity.",
          image: "/products/colors/macbook-neo/indigo-studio.jpg",
          alt: "MacBook Neo in Indigo",
          fallbackPriceText: "Confirm GH₵ price",
          buyPath: "/shop/buy-mac/macbook-neo",
          learnMorePath: "/mac/macbook-neo",
          specs: [
            { label: "Display", value: "13-inch Liquid Retina" },
            { label: "Chip", value: "Apple A18 Pro" },
            { label: "Finishes", value: "Silver, Blush, Citrus, Indigo" },
            { label: "Best For", value: "Students, writing, browsing & everyday AI" },
          ],
        },
        {
          slug: "macbook-air-13-inch-m4",
          name: "MacBook Air 13″",
          badge: "Most Popular",
          tagline: "Strikingly thin, fanless M-series power with up to 18 hours battery.",
          image: "/products/colors/macbook-air/sky-blue-13-studio.jpg",
          alt: "MacBook Air 13-inch in Sky Blue",
          fallbackPriceText: "From GH₵ 17,500",
          buyPath: "/shop/buy-mac/macbook-air-13-inch-m4",
          learnMorePath: "/mac/macbook-air",
          specs: [
            { label: "Display", value: "13.6-inch Liquid Retina · 500 nits" },
            { label: "Chip", value: "Apple M4 / M5" },
            { label: "Finishes", value: "Sky Blue, Silver, Starlight, Midnight" },
            { label: "Best For", value: "Professionals, creatives & heavy multitasking" },
          ],
        },
        {
          slug: "macbook-pro-14-inch-m4",
          name: "MacBook Pro 14″",
          badge: "Pro Workstation",
          tagline: "Liquid Retina XDR display, active cooling, and pro port expansion.",
          image: "/products/colors/macbook-pro/space-black-14-studio.jpg",
          alt: "MacBook Pro 14-inch in Space Black",
          fallbackPriceText: "From GH₵ 24,500",
          buyPath: "/shop/buy-mac/macbook-pro-14-inch-m4",
          learnMorePath: "/mac/macbook-pro",
          specs: [
            { label: "Display", value: "14.2-inch Liquid Retina XDR · 120Hz" },
            { label: "Chip", value: "M4 / M4 Pro / M4 Max" },
            { label: "Finishes", value: "Space Black, Silver" },
            { label: "Best For", value: "4K video, software engineering & 3D" },
          ],
        },
      ],
    },
    curatedShowcase: {
      eyebrow: "MAC ESSENTIALS",
      title: "Pair your MacBook Neo with genuine accessories.",
      ctaLabel: "Shop all Mac Accessories",
      ctaPath: "/accessories",
      items: [
        { productSlug: "magic-mouse", eyebrow: "Wireless Control" },
        { productSlug: "apple-usb-c-charge-cable", eyebrow: "Braided USB-C" },
        { productSlug: "apple-35w-dual-usb-c-power-adapter", eyebrow: "Dual-Port Charging" },
        { productSlug: "airpods-4", eyebrow: "Everyday Audio" },
      ],
    },
  },

  // 3. Apple Watch Series 12 (/watch/apple-watch-series-12)
  "apple-watch-series-12": {
    finishShowcase: {
      eyebrow: "CASE FINISHES",
      title: "Crafted to complement every wrist.",
      subtitle: "Preview Apple Watch Series 12 finishes and jump straight into configuring case size and band.",
      tone: "light",
      buyPathOverride: "/shop/buy-watch/apple-watch-series-12",
      buyLabelPrefix: "Configure Series 12 in",
      finishes: [
        {
          name: "Black",
          swatchHex: "#17181a",
          description: "Glossy deep Jet Black silhouette with seamless curved wide-angle OLED glass.",
          image: "/products/colors/watch-s12/black-hero.jpg",
          alt: "Apple Watch Series 12 in Black",
          buyQueryColor: "Black",
        },
        {
          name: "Space Gray",
          swatchHex: "#55585f",
          description: "Refined anodized dark neutral aluminum suited for sport and business alike.",
          image: "/products/colors/watch-s12/space-gray-hero.jpg",
          alt: "Apple Watch Series 12 in Space Gray",
          buyQueryColor: "Space Gray",
        },
        {
          name: "Dark Bronze",
          swatchHex: "#5e493d",
          description: "Warm dark metallic bronze finish with understated architectural depth.",
          image: "/products/colors/watch-s12/dark-bronze-hero.jpg",
          alt: "Apple Watch Series 12 in Dark Bronze",
          buyQueryColor: "Dark Bronze",
        },
        {
          name: "Light Gold",
          swatchHex: "#dfd3be",
          description: "Subtle champagne-gold sheen that transitions effortlessly from gym to evening.",
          image: "/products/colors/watch-s12/light-gold-hero.jpg",
          alt: "Apple Watch Series 12 in Light Gold",
          buyQueryColor: "Light Gold",
        },
        {
          name: "Radiant Gold",
          swatchHex: "#cfa44a",
          description: "Polished luxury gold warmth echoing Buy & Sell GH's signature aesthetic.",
          image: "/products/colors/watch-s12/radiant-gold-hero.jpg",
          alt: "Apple Watch Series 12 in Radiant Gold",
          buyQueryColor: "Radiant Gold",
        },
        {
          name: "Natural Titanium",
          swatchHex: "#b8b4ad",
          description: "Featherlight aerospace-grade titanium with bright brushed durability.",
          image: "/products/colors/watch-s12/natural-titanium-studio.jpg",
          alt: "Apple Watch Series 12 in Natural Titanium",
          buyQueryColor: "Natural Titanium",
        },
      ],
    },
    featureTabs: {
      eyebrow: "HEALTH, FITNESS & CONTINUITY",
      title: "Engineered for every hour of your day.",
      tone: "light",
      tabs: [
        {
          id: "watch-health",
          label: "Health & Vitals",
          eyebrow: "24/7 SENSING",
          title: "Cardiovascular and sleep insights at a glance.",
          copy: "Track overnight HRV, sleep stages, ECG recordings, and heart-rate alerts automatically from a remarkably thin, comfortable case you can wear through sleep.",
          metric: { value: "24/7", label: "Biosensor Precision" },
          pills: ["ECG App", "Sleep Stages", "Heart Rate Alerts", "Vitals Tracking"],
          image: { src: "/products/campaigns/watch-sensor-detail.webp", alt: "Apple Watch Series 12 back crystal health sensors" },
        },
        {
          id: "watch-workouts",
          label: "Workouts",
          eyebrow: "TRAINING METRICS",
          title: "Custom heart-rate zones, running metrics, and 50m swimproof durability.",
          copy: "Track morning runs in Cantonments, pool laps, and gym sessions with clear wide-angle OLED metrics visible even under direct midday sun.",
          metric: { value: "50m", label: "Water Resistance" },
          pills: ["Heart Rate Zones", "Swimproof", "Training Load", "Custom Workouts"],
          image: { src: "/products/watch-redesign/eco-watch-fitness.webp", alt: "Apple Watch fitness tracking" },
        },
        {
          id: "watch-bands",
          label: "Bands & Style",
          eyebrow: "INSTANT PERSONALIZATION",
          title: "Swap bands in seconds — from Sport Loop to Milanese.",
          copy: "Switch effortlessly between breathable athletic bands for workouts and refined woven or metallic straps for formal occasions and office days.",
          metric: { value: "80% in 30m", label: "Fast USB-C Charging" },
          pills: ["Sport Band", "Sport Loop", "Milanese Loop", "Fast Charge"],
          image: { src: "/products/watch-redesign/essentials-watch-bands.webp", alt: "Apple Watch interchangeable bands" },
        },
      ],
    },
    comparison: {
      eyebrow: "COMPARE APPLE WATCH",
      title: "Which Apple Watch fits your wrist?",
      columns: [
        {
          slug: "apple-watch-series-12",
          name: "Watch Series 12",
          badge: "Flagship Everyday",
          tagline: "Ultra-thin wide-angle OLED display and advanced health sensing.",
          image: "/products/watch-redesign/lineup-watch-series-12.webp",
          alt: "Apple Watch Series 12",
          fallbackPriceText: "From GH₵ 13,000",
          buyPath: "/shop/buy-watch/apple-watch-series-12",
          learnMorePath: "/watch/apple-watch-series-12",
          specs: [
            { label: "Display", value: "Always-On Wide-Angle OLED" },
            { label: "Health", value: "ECG, Sleep & Vitals Sensing" },
            { label: "Water", value: "50m Swimproof" },
            { label: "Best For", value: "Everyday health, style & calls" },
          ],
        },
        {
          slug: "apple-watch-ultra-4",
          name: "Watch Ultra 4",
          badge: "Extreme Endurance",
          tagline: "49mm titanium case, multi-day battery, and precision dual-frequency GPS.",
          image: "/products/watch-redesign/lineup-watch-ultra-4.webp",
          alt: "Apple Watch Ultra 4",
          fallbackPriceText: "Confirm GH₵ price",
          buyPath: "/shop/buy-watch/apple-watch-ultra-4",
          learnMorePath: "/watch/apple-watch-ultra-4",
          specs: [
            { label: "Display", value: "49mm Ultra-Bright Flat Sapphire" },
            { label: "Battery", value: "Multi-day endurance + Action Button" },
            { label: "Water", value: "100m Dive-Ready" },
            { label: "Best For", value: "Endurance sports & maximum battery" },
          ],
        },
        {
          slug: "apple-watch-se-3",
          name: "Watch SE 3",
          badge: "Essential Value",
          tagline: "Core fitness tracking, safety alerts, and smooth iPhone connectivity.",
          image: "/products/watch-redesign/lineup-watch-se-3.webp",
          alt: "Apple Watch SE 3",
          fallbackPriceText: "Confirm GH₵ price",
          buyPath: "/shop/buy-watch/apple-watch-se-3",
          learnMorePath: "/watch/apple-watch-se-3",
          specs: [
            { label: "Display", value: "Retina OLED Display" },
            { label: "Health", value: "Heart Rate, Sleep & Crash Detection" },
            { label: "Water", value: "50m Swimproof" },
            { label: "Best For", value: "First Apple Watch & daily fitness" },
          ],
        },
      ],
    },
    curatedShowcase: {
      eyebrow: "PAIR WITH YOUR WATCH",
      title: "Power and audio companions.",
      ctaLabel: "Explore Watch Store",
      ctaPath: "/watch",
      items: [
        { productSlug: "apple-watch-magnetic-fast-charger-to-usb-c-cable", eyebrow: "Fast Charging" },
        { productSlug: "apple-20w-usb-c-power-adapter", eyebrow: "UK 3-Pin Adapter", fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png" },
        { productSlug: "airpods-pro-3", eyebrow: "Workout Audio", fallbackImage: "/products/story/airpods-pro-3-case-studio.jpg" },
        { productSlug: "iphone-18-pro", eyebrow: "Flagship Pairing" },
      ],
    },
  },

  // 4. iPhone Duo (/iphone/iphone-duo) — preserves existing homepage & learn-more video untouched!
  "iphone-duo": {
    finishShowcase: {
      eyebrow: "TWO SIGNATURE FINISHES",
      title: "Unfold your finish from every angle.",
      subtitle: "Compare Pure White and Space Black across front, folded side profile, and studio views.",
      tone: "light",
      buyPathOverride: "/shop/buy-iphone/iphone-duo",
      buyLabelPrefix: "Explore iPhone Duo in",
      finishes: [
        {
          name: "Pure White",
          swatchHex: "#eceef0",
          description: "Luminous star-white exterior paired with a bright precision metal hinge.",
          image: "/products/colors/iphone-duo/pure-white-front.jpg",
          alt: "iPhone Duo in Pure White front open view",
          gallery: [
            { label: "Open Front", src: "/products/colors/iphone-duo/pure-white-front.jpg", alt: "iPhone Duo Pure White front" },
            { label: "Folded Profile", src: "/products/colors/iphone-duo/pure-white-side.jpg", alt: "iPhone Duo Pure White side" },
            { label: "Studio View", src: "/products/colors/iphone-duo/pure-white-studio.jpg", alt: "iPhone Duo Pure White studio" },
          ],
          buyQueryColor: "Pure White",
        },
        {
          name: "Space Black",
          swatchHex: "#1d1f24",
          description: "Stealth matte Space Black finish highlighting the razor-thin seamless fold.",
          image: "/products/colors/iphone-duo/space-black-front.webp",
          alt: "iPhone Duo in Space Black front open view",
          gallery: [
            { label: "Open Front", src: "/products/colors/iphone-duo/space-black-front.webp", alt: "iPhone Duo Space Black front" },
            { label: "Folded Profile", src: "/products/colors/iphone-duo/space-black-side.webp", alt: "iPhone Duo Space Black side" },
            { label: "Studio View", src: "/products/colors/iphone-duo/space-black-studio.jpg", alt: "iPhone Duo Space Black studio" },
          ],
          buyQueryColor: "Space Black",
        },
      ],
    },
    featureTabs: {
      eyebrow: "THREE WAYS TO UNFOLD",
      title: "Pocket-sized convenience meets tablet-sized productivity.",
      tone: "light",
      tabs: [
        {
          id: "duo-folded",
          label: "Pocket Folded",
          eyebrow: "SINGLE-HANDED REACH",
          title: "Fast replies and navigation without unfolding.",
          copy: "Use the crisp outer cover display one-handed to answer WhatsApp messages, check directions across Accra, or scan QR codes in seconds.",
          metric: { value: "Compact", label: "One-Handed Cover Screen" },
          pills: ["Instant Replies", "Zero-Gap Fold", "Pocket Friendly"],
          image: { src: "/products/campaigns/iphone-duo-folded.webp", alt: "iPhone Duo folded compact mode" },
        },
        {
          id: "duo-open",
          label: "Widescreen Open",
          eyebrow: "DUAL-CANVAS WORKSPACE",
          title: "Run two full apps side by side.",
          copy: "Open iPhone Duo to compare invoices next to WhatsApp chats, sketch presentations, or watch cinema-grade widescreen video anywhere you travel.",
          metric: { value: "2 Apps", label: "Side-by-Side Split View" },
          pills: ["Drag & Drop", "Widescreen OLED", "Dual-Cell Battery"],
          image: { src: "/products/iphone-redesign/hero-iphone-duo-clean.png", alt: "iPhone Duo open dual-screen display" },
        },
        {
          id: "duo-flex",
          label: "Freestanding Flex",
          eyebrow: "MULTI-ANGLE HINGE",
          title: "Set it down for hands-free calls and stable photography.",
          copy: "The precision hinge holds steady at custom angles for hands-free FaceTime calls, Zoom meetings, and steady low-light time-lapse shots without a tripod.",
          metric: { value: "180°", label: "Precision Hinge Control" },
          pills: ["Hands-Free Calls", "Tabletop Tripod Mode", "Titanium Hinge Core"],
          image: { src: "/products/campaigns/iphone-duo-side.webp", alt: "iPhone Duo slim hinge side profile" },
        },
      ],
    },
    comparison: {
      eyebrow: "FLAGSHIP COMPARISON",
      title: "iPhone Duo vs. iPhone 18 Pro vs. iPhone Air.",
      columns: [
        {
          slug: "iphone-duo",
          name: "iPhone Duo",
          badge: "Foldable Canvas",
          tagline: "The largest foldable display ever on iPhone.",
          image: "/products/iphone-redesign/hero-iphone-duo-clean.png",
          alt: "iPhone Duo",
          fallbackPriceText: "From GH₵ 28,000",
          buyPath: "/shop/buy-iphone/iphone-duo",
          learnMorePath: "/iphone/iphone-duo",
          specs: [
            { label: "Form Factor", value: "Foldable Dual-Canvas" },
            { label: "Multitasking", value: "Side-by-side split apps" },
            { label: "Camera", value: "48MP Pro Fusion Dual-Mode" },
            { label: "Finishes", value: "Pure White, Space Black" },
          ],
        },
        {
          slug: "iphone-18-pro",
          name: "iPhone 18 Pro",
          badge: "Pro Camera Flagship",
          tagline: "Triple 48MP Pro Fusion + 5x Telephoto in titanium.",
          image: "/products/iphone-redesign/lineup-iphone-18-pro.webp",
          alt: "iPhone 18 Pro",
          fallbackPriceText: "From GH₵ 20,500",
          buyPath: "/shop/buy-iphone/iphone-18-pro",
          learnMorePath: "/iphone/iphone-18-pro",
          specs: [
            { label: "Form Factor", value: "6.3″ / 6.9″ Titanium Unibody" },
            { label: "Display", value: "Super Retina XDR · 120Hz" },
            { label: "Camera", value: "Triple 48MP + 5x Telephoto" },
            { label: "Finishes", value: "Deep Burgundy, Space Black, Titanium, Light Blue" },
          ],
        },
        {
          slug: "iphone-air",
          name: "iPhone Air",
          badge: "Featherlight",
          tagline: "Ultra-slim silhouette built for effortless carry.",
          image: "/products/iphone-redesign/lineup-iphone-air.webp",
          alt: "iPhone Air",
          fallbackPriceText: "From GH₵ 17,500",
          buyPath: "/shop/buy-iphone/iphone-air",
          learnMorePath: "/iphone/iphone-air",
          specs: [
            { label: "Form Factor", value: "Ultra-Thin 6.6″ Profile" },
            { label: "Display", value: "Super Retina XDR · Always-On" },
            { label: "Camera", value: "48MP Fusion Main" },
            { label: "Finishes", value: "Sky Blue, Light Gold, Cloud White, Space Black" },
          ],
        },
      ],
    },
    curatedShowcase: {
      eyebrow: "COMPANIONS FOR IPHONE DUO",
      title: "Power and audio ready from day one.",
      ctaLabel: "Browse all Accessories",
      ctaPath: "/accessories",
      items: [
        { productSlug: "apple-20w-usb-c-power-adapter", eyebrow: "UK 3-Pin Fast Charge", fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png" },
        { productSlug: "apple-magsafe-charger", eyebrow: "Wireless Charging", fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png" },
        { productSlug: "airpods-pro-3", eyebrow: "Immersive Audio", fallbackImage: "/products/story/airpods-pro-3-case-studio.jpg" },
        { productSlug: "apple-watch-series-12", eyebrow: "Wrist Continuity" },
      ],
    },
  },

  // 5. Apple HomeView (/learn-more/apple-home-view)
  "apple-home-view": {
    featureTabs: {
      eyebrow: "DESIGNED FOR EVERY ROOM",
      title: "A calmer, smarter center for your entire home.",
      subtitle: "Explore how Apple HomeView brings room dashboards, smart-home controls, and private household assistance together.",
      tone: "light",
      tabs: [
        {
          id: "hv-hub",
          label: "Tabletop Hub",
          eyebrow: "SCULPTURAL HARDWARE",
          title: "7-inch Liquid Retina display on a brushed aluminum base.",
          copy: "Tilts smoothly on a precision hinge for kitchen counters, bedside tables, or living-room consoles — giving everyone in the home one clear, glanceable view.",
          metric: { value: "7-inch", label: "Liquid Retina Display" },
          pills: ["Domed Aluminum Base", "Adjustable Hinge", "Adaptive Brightness", "Room-Filling Audio"],
          image: { src: "/products/story/homeview-studio-clean.png", alt: "Apple HomeView 7-inch display on brushed silver dome base" },
        },
        {
          id: "hv-living",
          label: "Living Room",
          eyebrow: "AMBIENT CONTROL",
          title: "Lights, climate, and cameras under one clean roof.",
          copy: "Adjust smart bulbs, trigger evening scenes, check compatible security cameras, and stream music with native support for Apple Home and Matter accessories.",
          metric: { value: "1 Dashboard", label: "Apple Home & Matter" },
          pills: ["Lighting Scenes", "Climate Sensors", "Camera Feeds", "Matter Ready"],
          image: { src: "/products/story/homeview-living-room.jpg", alt: "Apple HomeView displayed on sunlit living room oak console", fit: "cover" },
        },
        {
          id: "hv-family",
          label: "Family & Privacy",
          eyebrow: "PRIVATE BY DESIGN",
          title: "Multi-user recognition that keeps personal data private.",
          copy: "Each family member sees their own reminders, schedules, and music playlists while personal messages remain protected with end-to-end encrypted home privacy.",
          metric: { value: "Multi-User", label: "Private Household Profiles" },
          pills: ["Siri AI", "Hands-Free FaceTime", "Whole-Home Intercom", "End-to-End Encrypted"],
          image: { src: "/products/iphone-redesign/eco-iphone-mac.webp", alt: "Seamless Apple ecosystem continuity at home" },
        },
      ],
    },
    curatedShowcase: {
      eyebrow: "HOMEVIEW RESERVATIONS & ECOSYSTEM",
      title: "Reserve HomeView or shop compatible Apple devices today.",
      subtitle: "HomeView availability is confirmed via our dedicated /shop/buy-home-view experience, alongside ready-to-buy ecosystem devices in Accra.",
      ctaLabel: "Open HomeView Shop & Reservation",
      ctaPath: "/shop/buy-home-view",
      items: [
        { productSlug: "ipad-air", eyebrow: "Home Control Tablet" },
        { productSlug: "airpods-pro-3", eyebrow: "Private Listening", fallbackImage: "/products/story/airpods-pro-3-case-studio.jpg" },
        { productSlug: "iphone-18-pro", eyebrow: "Apple Home Setup" },
        { productSlug: "apple-watch-series-12", eyebrow: "Wrist Smart Controls" },
      ],
    },
  },

  // 6. Gifts They Will Love (/learn-more/gifts-they-will-love & /gifts)
  "gifts-they-will-love": {
    curatedShowcase: {
      eyebrow: "INTERACTIVE GIFT FINDER",
      title: "Shop curated gifts ready across Ghana.",
      subtitle: "Filter genuine Apple devices and essentials by recipient style — every price updates live in Ghana Cedis.",
      ctaLabel: "Browse Full Store",
      ctaPath: "/store",
      categories: [
        { id: "all", label: "All Curated Gifts" },
        { id: "flagship", label: "Flagship Upgrades" },
        { id: "audio-watch", label: "Audio & Watch" },
        { id: "study-work", label: "Students & Creators" },
        { id: "essentials", label: "Accessories & Chargers" },
      ],
      items: [
        { productSlug: "iphone-18-pro", categoryId: "flagship", eyebrow: "Centerpiece Gift" },
        { productSlug: "iphone-17", categoryId: "flagship", eyebrow: "Everyday Favorite" },
        { productSlug: "airpods-pro-3", categoryId: "audio-watch", eyebrow: "Top Audio Gift", fallbackImage: "/products/story/airpods-pro-3-case-studio.jpg" },
        { productSlug: "apple-watch-series-12", categoryId: "audio-watch", eyebrow: "Wellness & Style" },
        { productSlug: "airpods-4", categoryId: "audio-watch", eyebrow: "Instant Crowd-Pleaser" },
        { productSlug: "macbook-neo", categoryId: "study-work", eyebrow: "Colorful Student Mac", fallbackImage: "/products/colors/macbook-neo/citrus-open.webp" },
        { productSlug: "macbook-air-13-inch-m4", categoryId: "study-work", eyebrow: "Career & Creative Power" },
        { productSlug: "ipad-air", categoryId: "study-work", eyebrow: "Notes, Art & Streaming" },
        { productSlug: "apple-pencil-pro", categoryId: "essentials", eyebrow: "For iPad Creators" },
        { productSlug: "apple-magsafe-iphone-case", categoryId: "essentials", eyebrow: "Everyday Protection", fallbackImage: "/products/iphone-redesign/essentials-magsafe-cases-clean.png" },
        { productSlug: "apple-20w-usb-c-power-adapter", categoryId: "essentials", eyebrow: "Ghana UK 3-Pin Essential", fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png" },
        { productSlug: "apple-magsafe-charger", categoryId: "essentials", eyebrow: "Effortless Charging", fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png" },
      ],
    },
    featureTabs: {
      eyebrow: "GIFTING MADE EFFORTLESS",
      title: "Four ways Buy & Sell GH helps you get it right.",
      tone: "light",
      tabs: [
        {
          id: "gift-flagship",
          label: "Sealed Brand New",
          eyebrow: "FACTORY AUTHENTIC",
          title: "Unwrap genuine sealed Apple hardware with confidence.",
          copy: "Every Brand New gift arrives factory-sealed with serial verification and authentic manufacturer warranty, ready for personal pickup at Dome Pillar 2 or courier dispatch.",
          metric: { value: "100%", label: "Verified Authentic Stock" },
          pills: ["Factory Sealed", "Serial Verified", "Same-Day Accra Pickup", "Nationwide Courier"],
          image: { src: "/products/story/gifts-collection-hero.jpg", alt: "Curated Apple gift collection flat-lay", fit: "cover" },
        },
        {
          id: "gift-cards",
          label: "Gift Cards",
          eyebrow: "ZERO GUESSWORK",
          title: "Let them choose their exact color, storage, and model.",
          copy: "Unsure whether they want Sky Blue or Midnight, 256GB or 512GB? Give a Buy & Sell GH Gift Card so they pick their dream upgrade whenever they are ready.",
          metric: { value: "Flexible", label: "Redeemable In-Store & Online" },
          pills: ["Instant Gifting", "No Size Guesswork", "WhatsApp Assistance"],
          image: { src: "/products/store-redesign/help-gift-cards.webp", alt: "Buy & Sell GH Gift Cards" },
        },
        {
          id: "gift-trade",
          label: "Trade-In & Save",
          eyebrow: "SMART UPGRADES",
          title: "Offset a big gift with Trade-In or Pay Small-Small.",
          copy: "Bring an existing iPhone, iPad, or MacBook to Dome Pillar 2 for a fair physical valuation credit, or ask our Accra team about structured installment plans.",
          metric: { value: "Dome Pillar 2", label: "Instant Valuation in Accra" },
          pills: ["Trade-In Credit", "Pay Small-Small", "Mobile Money Supported"],
          image: { src: "/products/iphone-redesign/why-trade-in-clean.png", alt: "Trade in an existing device toward a gift upgrade" },
        },
      ],
    },
  },

  // 7. iPad Air (/ipad/ipad-air)
  "ipad-air": {
    finishShowcase: {
      eyebrow: "TWO SIZES · FOUR FINISHES",
      title: "Explore iPad Air in 11-inch and 13-inch.",
      subtitle: "Toggle screen size and finish to see the exact anodized aluminum colorway before configuring.",
      tone: "light",
      sizeOptions: ["11-inch", "13-inch"],
      buyPathOverride: "/shop/buy-ipad/ipad-air",
      buyLabelPrefix: "Buy iPad Air in",
      finishes: [
        {
          name: "Blue",
          swatchHex: "#9ab8dc",
          description: "Fresh soft metallic Blue recycled aluminum — bright, modern, and unmistakable.",
          image: "/products/colors/ipad-air/blue-11-studio.jpg",
          alt: "iPad Air in Blue",
          sizeImages: {
            "11-inch": { src: "/products/colors/ipad-air/blue-11-studio.jpg", alt: "11-inch iPad Air in Blue" },
            "13-inch": { src: "/products/colors/ipad-air/blue-13-studio.jpg", alt: "13-inch iPad Air in Blue" },
          },
          buyQueryColor: "Blue",
        },
        {
          name: "Purple",
          swatchHex: "#a799c8",
          description: "Refined pale lavender-purple aluminum with matching chamfered edges.",
          image: "/products/colors/ipad-air/purple-11-studio.jpg",
          alt: "iPad Air in Purple",
          sizeImages: {
            "11-inch": { src: "/products/colors/ipad-air/purple-11-studio.jpg", alt: "11-inch iPad Air in Purple" },
            "13-inch": { src: "/products/colors/ipad-air/purple-13-studio.jpg", alt: "13-inch iPad Air in Purple" },
          },
          buyQueryColor: "Purple",
        },
        {
          name: "Starlight",
          swatchHex: "#e5dec9",
          description: "Warm silver-champagne neutrality that pairs effortlessly with white or black keyboards.",
          image: "/products/colors/ipad-air/starlight-11-studio.jpg",
          alt: "iPad Air in Starlight",
          sizeImages: {
            "11-inch": { src: "/products/colors/ipad-air/starlight-11-studio.jpg", alt: "11-inch iPad Air in Starlight" },
            "13-inch": { src: "/products/colors/ipad-air/starlight-13-studio.jpg", alt: "13-inch iPad Air in Starlight" },
          },
          buyQueryColor: "Starlight",
        },
        {
          name: "Space Gray",
          swatchHex: "#5b5e66",
          description: "Classic architectural graphite finish built for studio and executive workflows.",
          image: "/products/colors/ipad-air/space-gray-11-studio.jpg",
          alt: "iPad Air in Space Gray",
          sizeImages: {
            "11-inch": { src: "/products/colors/ipad-air/space-gray-11-studio.jpg", alt: "11-inch iPad Air in Space Gray" },
            "13-inch": { src: "/products/colors/ipad-air/space-gray-13-studio.jpg", alt: "13-inch iPad Air in Space Gray" },
          },
          buyQueryColor: "Space Gray",
        },
      ],
    },
    featureTabs: {
      eyebrow: "CREATE, SKETCH & MULTITASK",
      title: "Turn iPad Air into a sketchbook, notebook, or workstation.",
      tone: "light",
      tabs: [
        {
          id: "ipad-pencil",
          label: "Apple Pencil Pro",
          eyebrow: "PRECISION STYLUS",
          title: "Squeeze, barrel roll, and tactile haptics.",
          copy: "Annotate lecture slides, draft architectural plans, and paint with pixel-level precision while magnetic charging keeps Apple Pencil Pro always ready on the side edge.",
          metric: { value: "Low Latency", label: "Pixel-Accurate Input" },
          pills: ["Squeeze Palette", "Barrel Roll", "Haptic Feedback", "Find My"],
          image: { src: "/products/ipad-redesign/essentials-apple-pencil.webp", alt: "Apple Pencil Pro beside iPad Air" },
        },
        {
          id: "ipad-keyboard",
          label: "Magic Keyboard",
          eyebrow: "LAPTOP VERSATILITY",
          title: "Floating cantilever typing with a built-in trackpad.",
          copy: "Snap magnetically into a responsive backlit keyboard with a 14-key function row, glass trackpad, and pass-through USB-C charging.",
          metric: { value: "14-Key", label: "Function Row + Trackpad" },
          pills: ["Cantilever Stand", "USB-C Pass-Through", "Responsive Trackpad"],
          image: { src: "/products/ipad-redesign/essentials-keyboards.webp", alt: "Magic Keyboard for iPad Air" },
        },
        {
          id: "ipad-mac",
          label: "iPad + Mac",
          eyebrow: "SIDE-BY-SIDE DISPLAY",
          title: "Extend your Mac workspace wirelessly with Sidecar.",
          copy: "Use iPad Air as a crisp wireless second display for your MacBook or move one cursor seamlessly between Mac and iPad with Universal Control.",
          metric: { value: "Wireless", label: "Sidecar & Universal Control" },
          pills: ["Sidecar Display", "Universal Control", "AirDrop", "iCloud Drive"],
          image: { src: "/products/ipad-redesign/eco-ipad-mac.webp", alt: "iPad Air working beside MacBook" },
        },
      ],
    },
    comparison: {
      eyebrow: "COMPARE IPAD MODELS",
      title: "Which iPad matches your workflow?",
      columns: [
        {
          slug: "ipad-air",
          name: "iPad Air",
          badge: "Best All-Rounder",
          tagline: "Serious M-series power in 11-inch and 13-inch Liquid Retina.",
          image: "/products/ipad-redesign/lineup-ipad-air.webp",
          alt: "iPad Air",
          fallbackPriceText: "Confirm GH₵ price",
          buyPath: "/shop/buy-ipad/ipad-air",
          learnMorePath: "/ipad/ipad-air",
          specs: [
            { label: "Sizes", value: "11-inch & 13-inch Liquid Retina" },
            { label: "Chip", value: "Apple M-series silicon" },
            { label: "Accessories", value: "Apple Pencil Pro & Magic Keyboard" },
            { label: "Finishes", value: "Blue, Purple, Starlight, Space Gray" },
          ],
        },
        {
          slug: "ipad-pro-11-inch-m4",
          name: "iPad Pro",
          badge: "Ultimate Pro",
          tagline: "Ultra Retina XDR Tandem OLED in an impossibly thin design.",
          image: "/products/ipad-redesign/lineup-ipad-pro.webp",
          alt: "iPad Pro",
          fallbackPriceText: "Confirm GH₵ price",
          buyPath: "/shop/buy-ipad/ipad-pro-11-inch-m4",
          learnMorePath: "/ipad/ipad-pro",
          specs: [
            { label: "Sizes", value: "11-inch & 13-inch Tandem OLED" },
            { label: "Chip", value: "Apple M4 / M5" },
            { label: "Display", value: "120Hz ProMotion XDR" },
            { label: "Finishes", value: "Space Black, Silver" },
          ],
        },
        {
          slug: "ipad-a16",
          name: "iPad (A16)",
          badge: "Everyday Essential",
          tagline: "Colorful all-screen Liquid Retina value for home and school.",
          image: "/products/ipad-redesign/lineup-ipad-a16.webp",
          alt: "iPad A16",
          fallbackPriceText: "Confirm GH₵ price",
          buyPath: "/shop/buy-ipad/ipad-a16",
          learnMorePath: "/ipad",
          specs: [
            { label: "Sizes", value: "11-inch Liquid Retina" },
            { label: "Chip", value: "Apple A16 chip" },
            { label: "Accessories", value: "Apple Pencil (USB-C) & Keyboard Folio" },
            { label: "Best For", value: "Study, streaming & family use" },
          ],
        },
      ],
    },
    curatedShowcase: {
      eyebrow: "IPAD AIR ESSENTIALS",
      title: "Add Apple Pencil and Magic Keyboard.",
      ctaLabel: "Shop all iPad Accessories",
      ctaPath: "/accessories",
      items: [
        { productSlug: "apple-pencil-pro", eyebrow: "Pro Stylus" },
        { productSlug: "apple-pencil-usb-c", eyebrow: "Everyday Stylus" },
        { productSlug: "magic-keyboard-for-ipad", eyebrow: "Workstation Keyboard" },
        { productSlug: "apple-20w-usb-c-power-adapter", eyebrow: "UK 3-Pin Adapter", fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png" },
      ],
    },
  },

  // 8. MacBook Air (/mac/macbook-air)
  "macbook-air": {
    finishShowcase: {
      eyebrow: "FOUR ANODIZED FINISHES",
      title: "Strikingly thin in 13-inch and 15-inch.",
      subtitle: "Toggle between Sky Blue, Silver, Starlight, and Midnight across open and lid angles.",
      tone: "light",
      sizeOptions: ["13-inch", "15-inch"],
      buyPathOverride: "/shop/buy-mac/macbook-air-13-inch-m4",
      buyLabelPrefix: "Buy MacBook Air in",
      finishes: [
        {
          name: "Sky Blue",
          swatchHex: "#b7cee3",
          description: "Metallic light blue aluminum that shifts subtly from cool silver to sky tint.",
          image: "/products/colors/macbook-air/sky-blue-open.webp",
          alt: "MacBook Air in Sky Blue",
          gallery: [
            { label: "Open View", src: "/products/colors/macbook-air/sky-blue-open.webp", alt: "MacBook Air Sky Blue open" },
            { label: "Lid Profile", src: "/products/colors/macbook-air/sky-blue-lid.webp", alt: "MacBook Air Sky Blue closed lid" },
            { label: "Studio View", src: "/products/colors/macbook-air/sky-blue-13-studio.jpg", alt: "MacBook Air Sky Blue studio" },
          ],
          sizeImages: {
            "13-inch": { src: "/products/colors/macbook-air/sky-blue-13-studio.jpg", alt: "13-inch MacBook Air in Sky Blue" },
            "15-inch": { src: "/products/colors/macbook-air/sky-blue-15-studio.jpg", alt: "15-inch MacBook Air in Sky Blue" },
          },
          buyQueryColor: "Sky Blue",
        },
        {
          name: "Midnight",
          swatchHex: "#252b38",
          description: "Deep ink-navy anodized aluminum sealed to help reduce fingerprints.",
          image: "/products/colors/macbook-air/midnight-open.webp",
          alt: "MacBook Air in Midnight",
          gallery: [
            { label: "Open View", src: "/products/colors/macbook-air/midnight-open.webp", alt: "MacBook Air Midnight open" },
            { label: "Lid Profile", src: "/products/colors/macbook-air/midnight-lid.webp", alt: "MacBook Air Midnight closed lid" },
            { label: "Studio View", src: "/products/colors/macbook-air/midnight-13-studio.jpg", alt: "MacBook Air Midnight studio" },
          ],
          sizeImages: {
            "13-inch": { src: "/products/colors/macbook-air/midnight-13-studio.jpg", alt: "13-inch MacBook Air in Midnight" },
            "15-inch": { src: "/products/colors/macbook-air/midnight-15-studio.jpg", alt: "15-inch MacBook Air in Midnight" },
          },
          buyQueryColor: "Midnight",
        },
        {
          name: "Starlight",
          swatchHex: "#e6decb",
          description: "Soft warm gold-silver balance tailored for bright modern desks.",
          image: "/products/colors/macbook-air/starlight-open.webp",
          alt: "MacBook Air in Starlight",
          gallery: [
            { label: "Open View", src: "/products/colors/macbook-air/starlight-open.webp", alt: "MacBook Air Starlight open" },
            { label: "Lid Profile", src: "/products/colors/macbook-air/starlight-lid.webp", alt: "MacBook Air Starlight closed lid" },
            { label: "Studio View", src: "/products/colors/macbook-air/starlight-13-studio.jpg", alt: "MacBook Air Starlight studio" },
          ],
          sizeImages: {
            "13-inch": { src: "/products/colors/macbook-air/starlight-13-studio.jpg", alt: "13-inch MacBook Air in Starlight" },
            "15-inch": { src: "/products/colors/macbook-air/starlight-15-studio.jpg", alt: "15-inch MacBook Air in Starlight" },
          },
          buyQueryColor: "Starlight",
        },
        {
          name: "Silver",
          swatchHex: "#d6d8dc",
          description: "Iconic brushed Apple silver aluminum with enduring clarity.",
          image: "/products/colors/macbook-air/silver-open.jpg",
          alt: "MacBook Air in Silver",
          gallery: [
            { label: "Open View", src: "/products/colors/macbook-air/silver-open.jpg", alt: "MacBook Air Silver open" },
            { label: "Lid Profile", src: "/products/colors/macbook-air/silver-lid.jpg", alt: "MacBook Air Silver closed lid" },
            { label: "Studio View", src: "/products/colors/macbook-air/silver-13-studio.jpg", alt: "MacBook Air Silver studio" },
          ],
          sizeImages: {
            "13-inch": { src: "/products/colors/macbook-air/silver-13-studio.jpg", alt: "13-inch MacBook Air in Silver" },
            "15-inch": { src: "/products/colors/macbook-air/silver-15-studio.jpg", alt: "15-inch MacBook Air in Silver" },
          },
          buyQueryColor: "Silver",
        },
      ],
    },
    featureTabs: {
      eyebrow: "WORK WITHOUT LIMITS",
      title: "Engineered for quiet speed anywhere in Ghana.",
      tone: "light",
      tabs: [
        {
          id: "mba-battery",
          label: "18-Hour Battery",
          eyebrow: "FANLESS ENDURANCE",
          title: "Power through full workdays without hunting for an outlet.",
          copy: "Apple Silicon delivers up to 18 hours of battery life in complete fanless silence — ideal for travel, client meetings, and reliable work across Accra.",
          metric: { value: "Up to 18 hrs", label: "Battery Life · 0 dB Fanless" },
          pills: ["Silent Design", "Fast Charge", "All-Day Stamina"],
          image: { src: "/products/colors/macbook-air/sky-blue-open.webp", alt: "MacBook Air open in Sky Blue" },
        },
        {
          id: "mba-continuity",
          label: "iPhone Mirroring",
          eyebrow: "MAC + IPHONE",
          title: "Use your iPhone right from your MacBook Air screen.",
          copy: "Drag photos straight from iPhone into Keynote, copy verification codes seamlessly, and take calls without picking up your phone.",
          metric: { value: "Seamless", label: "Continuity & AirDrop" },
          pills: ["iPhone Mirroring", "Universal Clipboard", "AirDrop"],
          image: { src: "/products/mac-redesign/eco-mac-iphone.webp", alt: "MacBook Air paired with iPhone" },
        },
        {
          id: "mba-ports",
          label: "MagSafe & Ports",
          eyebrow: "EXPANDABLE DESK",
          title: "Color-matched MagSafe 3 plus dual Thunderbolt 4.",
          copy: "Snap into safe magnetic charging while driving up to two external high-resolution monitors and fast SSD storage at the same time.",
          metric: { value: "2× TB4", label: "Plus MagSafe 3" },
          pills: ["Color-Matched MagSafe", "Dual External Displays", "Touch ID"],
          image: { src: "/products/campaigns/accessory-macbook-charger.webp", alt: "MacBook MagSafe 3 charger and cable" },
        },
      ],
    },
    comparison: {
      eyebrow: "COMPARE MACBOOK AIR SIZES",
      title: "13-inch vs. 15-inch vs. MacBook Pro 14-inch.",
      columns: [
        {
          slug: "macbook-air-13-inch-m4",
          name: "MacBook Air 13″",
          badge: "Ultra-Portable",
          tagline: "Featherlight mobility for study, travel, and daily work.",
          image: "/products/colors/macbook-air/sky-blue-13-studio.jpg",
          alt: "MacBook Air 13-inch",
          fallbackPriceText: "From GH₵ 17,500",
          buyPath: "/shop/buy-mac/macbook-air-13-inch-m4",
          learnMorePath: "/mac/macbook-air",
          specs: [
            { label: "Display", value: "13.6-inch Liquid Retina" },
            { label: "Audio", value: "Four-speaker sound system" },
            { label: "Battery", value: "Up to 18 hours" },
            { label: "Weight", value: "1.24 kg · 11.3 mm thin" },
          ],
        },
        {
          slug: "macbook-air-15-inch-m4",
          name: "MacBook Air 15″",
          badge: "Expansive Screen",
          tagline: "More room for split-window workflows in an impossibly thin body.",
          image: "/products/colors/macbook-air/midnight-15-studio.jpg",
          alt: "MacBook Air 15-inch",
          fallbackPriceText: "Confirm GH₵ price",
          buyPath: "/shop/buy-mac/macbook-air-15-inch-m4",
          learnMorePath: "/mac/macbook-air",
          specs: [
            { label: "Display", value: "15.3-inch Liquid Retina" },
            { label: "Audio", value: "Six-speaker + force-cancelling woofers" },
            { label: "Battery", value: "Up to 18 hours" },
            { label: "Weight", value: "1.51 kg · 11.5 mm thin" },
          ],
        },
        {
          slug: "macbook-pro-14-inch-m4",
          name: "MacBook Pro 14″",
          badge: "Maximum Power",
          tagline: "120Hz XDR display, HDMI, SDXC slot, and active thermal headroom.",
          image: "/products/colors/macbook-pro/space-black-14-studio.jpg",
          alt: "MacBook Pro 14-inch",
          fallbackPriceText: "From GH₵ 24,500",
          buyPath: "/shop/buy-mac/macbook-pro-14-inch-m4",
          learnMorePath: "/mac/macbook-pro",
          specs: [
            { label: "Display", value: "14.2-inch Liquid Retina XDR · 120Hz" },
            { label: "Ports", value: "3× Thunderbolt + HDMI + SDXC" },
            { label: "Cooling", value: "Active pro thermal system" },
            { label: "Best For", value: "4K editing, 3D & heavy dev builds" },
          ],
        },
      ],
    },
    curatedShowcase: {
      eyebrow: "MACBOOK AIR ACCESSORIES",
      title: "Build a cleaner desk and travel kit.",
      ctaLabel: "Shop all Accessories",
      ctaPath: "/accessories",
      items: [
        { productSlug: "apple-usb-c-to-magsafe-3-cable", eyebrow: "Color-Matched Power" },
        { productSlug: "apple-35w-dual-usb-c-power-adapter", eyebrow: "Dual-Device Adapter" },
        { productSlug: "magic-mouse", eyebrow: "Precision Wireless Mouse" },
        { productSlug: "airpods-pro-3", eyebrow: "Focus Audio", fallbackImage: "/products/story/airpods-pro-3-case-studio.jpg" },
      ],
    },
  },

  // 9. AirPods Pro 3 (/airpods/airpods-pro-3)
  "airpods-pro-3": {
    featureTabs: {
      eyebrow: "INTELLIGENT SOUND CONTROL",
      title: "Switch seamlessly between deep focus and the world around you.",
      subtitle: "Explore the acoustic technologies engineered into AirPods Pro 3.",
      tone: "ink",
      tabs: [
        {
          id: "ap3-anc",
          label: "Active Noise Cancellation",
          eyebrow: "DEEP QUIET",
          title: "Up to 2× more Active Noise Cancellation.",
          copy: "Ultra-low-noise microphones paired with the Apple H2 chip silence traffic hum, flights, and busy cafes while preserving rich bass and crisp vocal clarity.",
          metric: { value: "Up to 2×", label: "More Noise Cancellation" },
          pills: ["Apple H2 Chip", "5 Ear-Tip Sizes (incl. XXS)", "Acoustic Seal"],
          image: { src: "/products/story/airpods-pro-3-anc-dark.jpg", alt: "AirPods Pro 3 macro studio dark acoustic view" },
        },
        {
          id: "ap3-adaptive",
          label: "Adaptive Audio",
          eyebrow: "AUTOMATIC BALANCE",
          title: "Blends Noise Cancellation and Transparency in real time.",
          copy: "Conversation Awareness lowers media volume automatically the moment you start speaking, while Voice Isolation keeps your calls crisp even in breezy outdoor streets.",
          metric: { value: "Real-Time", label: "Conversation Awareness" },
          pills: ["Adaptive EQ", "Voice Isolation", "Personalized Volume"],
          image: { src: "/products/airpods-redesign/feature-adaptive.webp", alt: "AirPods Pro 3 Adaptive Audio" },
        },
        {
          id: "ap3-case",
          label: "MagSafe USB-C Case",
          eyebrow: "CHARGING & FIND MY",
          title: "Up to 24 hours total listening with Precision Finding.",
          copy: "Top up effortlessly with USB-C, MagSafe, Apple Watch, or Qi chargers, and pinpoint your case quickly using Ultra Wideband Precision Finding and the built-in case speaker.",
          metric: { value: "8h / 24h", label: "ANC Listening · With Case" },
          pills: ["USB-C & MagSafe", "UWB Precision Finding", "Built-In Speaker", "IP57 Dust & Sweat"],
          image: { src: "/products/story/airpods-pro-3-case-studio.jpg", alt: "AirPods Pro 3 MagSafe Charging Case and braided USB-C cable" },
        },
        {
          id: "ap3-workout",
          label: "Workouts & Health",
          eyebrow: "BUILT FOR MOVEMENT",
          title: "In-ear heart rate sensing and sweat-resistant endurance.",
          copy: "Track workout heart rate with supported Apple devices and push through intense sessions with IP57 sweat, dust, and water resistance.",
          metric: { value: "IP57", label: "Sweat, Dust & Water Resistant" },
          pills: ["Optical Heart Rate", "Hearing Health Support", "Secure Acoustic Fit"],
          image: { src: "/products/airpods-redesign/feature-workout.webp", alt: "AirPods Pro 3 workout heart rate sensing" },
        },
      ],
    },
    comparison: {
      eyebrow: "COMPARE AIRPODS",
      title: "Which AirPods are right for your ears?",
      columns: [
        {
          slug: "airpods-pro-3",
          name: "AirPods Pro 3",
          badge: "Best Noise Control",
          tagline: "In-ear silicone seal, up to 2× ANC, heart-rate sensing, and MagSafe USB-C.",
          image: "/products/airpods-redesign/compare-airpods-pro-3.webp",
          alt: "AirPods Pro 3",
          fallbackPriceText: "From GH₵ 3,600",
          buyPath: "/shop/buy-airpods/airpods-pro-3",
          learnMorePath: "/airpods/airpods-pro-3",
          specs: [
            { label: "Fit", value: "In-ear silicone (5 sizes incl. XXS)" },
            { label: "Noise Control", value: "Pro Active Noise Cancellation + Adaptive" },
            { label: "Battery", value: "Up to 8 hrs ANC · 24 hrs with case" },
            { label: "Charging", value: "USB-C, MagSafe, Watch & Qi" },
          ],
        },
        {
          slug: "airpods-4",
          name: "AirPods 4",
          badge: "Open-Ear Comfort",
          tagline: "Featherlight open-ear contour with Personalized Spatial Audio and USB-C.",
          image: "/products/airpods-redesign/compare-airpods-4.webp",
          alt: "AirPods 4",
          fallbackPriceText: "Confirm GH₵ price",
          buyPath: "/shop/buy-airpods/airpods-4",
          learnMorePath: "/airpods",
          specs: [
            { label: "Fit", value: "Open-ear contoured fit" },
            { label: "Noise Control", value: "Standard or ANC edition available" },
            { label: "Battery", value: "Up to 5 hrs · 30 hrs with case" },
            { label: "Charging", value: "Compact USB-C case" },
          ],
        },
        {
          slug: "airpods-max-usb-c",
          name: "AirPods Max",
          badge: "Over-Ear Studio",
          tagline: "Anodized aluminum over-ear canopy, memory-foam cushions, and lossless USB-C.",
          image: "/products/airpods-redesign/compare-airpods-max-2.webp",
          alt: "AirPods Max",
          fallbackPriceText: "Confirm GH₵ price",
          buyPath: "/shop/buy-airpods/airpods-max-usb-c",
          learnMorePath: "/airpods/airpods-max-2",
          specs: [
            { label: "Fit", value: "Over-ear memory foam + knit mesh" },
            { label: "Noise Control", value: "Pro-level Active Noise Cancellation" },
            { label: "Battery", value: "Up to 20 hours with ANC" },
            { label: "Charging", value: "USB-C + Smart Case" },
          ],
        },
      ],
    },
    curatedShowcase: {
      eyebrow: "PAIR WITH AIRPODS PRO 3",
      title: "Charging & everyday companions.",
      ctaLabel: "Shop all AirPods",
      ctaPath: "/airpods",
      items: [
        { productSlug: "apple-magsafe-charger", eyebrow: "Wireless Pad", fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png" },
        { productSlug: "apple-20w-usb-c-power-adapter", eyebrow: "UK 3-Pin Adapter", fallbackImage: "/products/iphone-redesign/essentials-charging-clean.png" },
        { productSlug: "apple-usb-c-charge-cable", eyebrow: "Braided USB-C" },
        { productSlug: "iphone-18-pro", eyebrow: "Seamless Pairing" },
      ],
    },
  },
};

export function getLearnMoreInteractiveExperience(slug?: string): LearnMoreInteractiveExperience | undefined {
  if (!slug) return undefined;
  const key = slug.trim().toLowerCase();
  if (learnMoreInteractiveExperiences[key]) return learnMoreInteractiveExperiences[key];
  if (key === "iphone-18-pro" || key === "iphone-18-pro-max") {
    return {
      finishShowcase: learnMoreInteractiveExperiences.iphone.finishShowcase,
      comparison: learnMoreInteractiveExperiences.iphone.comparison,
      curatedShowcase: learnMoreInteractiveExperiences.iphone.curatedShowcase,
    };
  }
  return undefined;
}
