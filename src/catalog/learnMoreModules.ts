import type { EditorialImage, EditorialTone } from "./editorialStories";
import type { ImagePresentationConfig } from "../cms/types";

export interface EditorialFinishAngle {
  label: string;
  src: string;
  alt: string;
  imagePresentation?: ImagePresentationConfig;
}

export interface EditorialFinishOption {
  name: string;
  swatchHex: string;
  swatchAccentHex?: string;
  description?: string;
  image: string;
  alt: string;
  imagePresentation?: ImagePresentationConfig;
  gallery?: EditorialFinishAngle[];
  /** Optional size-specific image overrides (e.g. 11-inch vs 13-inch iPad Air / 13-inch vs 15-inch MacBook Air) */
  sizeImages?: Record<string, { src: string; alt: string; imagePresentation?: ImagePresentationConfig }>;
  /** Exact color query parameter appended to buyPath (e.g. ?color=Sky%20Blue) */
  buyQueryColor?: string;
}

export interface EditorialFinishShowcase {
  enabled?: boolean;
  eyebrow: string;
  title: string;
  subtitle?: string;
  tone?: EditorialTone;
  sizeOptions?: string[];
  buyPathOverride?: string;
  buyLabelPrefix?: string;
  /** Admin-controlled editorial gallery display & autoplay options (slides within current colour only) */
  showThumbnails?: boolean;
  showCounter?: boolean;
  showDots?: boolean;
  autoplay?: boolean;
  autoplayIntervalMs?: number;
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
  enabled?: boolean;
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
  imagePresentation?: ImagePresentationConfig;
  fallbackPriceText?: string;
  buyPath: string;
  learnMorePath?: string;
  specs: Array<{ label: string; value: string }>;
}

export interface EditorialComparisonMatrix {
  enabled?: boolean;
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
  imagePresentation?: ImagePresentationConfig;
  buyPath?: string;
  learnMorePath?: string;
}

export interface EditorialCuratedShelf {
  enabled?: boolean;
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
            { label: "Front & Back", src: "/products/story/iphone-18-pro-supplied-burgundy-front-back.jpg", alt: "iPhone 18 Pro Deep Burgundy front and back" },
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
            { label: "Rear Profile", src: "/products/colors/iphone-18-pro-space-black.png", alt: "iPhone 18 Pro Space Black rear profile" },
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
            { label: "Front Display", src: "/products/story/iphone-18-pro-supplied-silver-front.jpg", alt: "iPhone 18 Pro Natural Titanium front display" },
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
            { label: "Front & Back", src: "/products/story/iphone-18-pro-supplied-blue-front-back.jpg", alt: "iPhone 18 Pro Light Blue front and back" },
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
          image: { src: "/products/learn-more-editorial/iphone/camera-macro.jpg", alt: "Dark brushed titanium triple-lens optical camera array macro", fit: "cover" },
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
          fallbackPriceText: "Confirm current price",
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
          fallbackPriceText: "Confirm current price",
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
          fallbackPriceText: "Confirm current price",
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
          fallbackPriceText: "Confirm current price",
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
          image: { src: "/products/learn-more-editorial/macbook-neo/campus-accra-workspace.jpg", alt: "Contemporary Accra studio workspace with anodized indigo laptop", fit: "cover" },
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
          image: { src: "/products/learn-more-editorial/macbook-neo/keyboard-touchid-macro.jpg", alt: "Close macro of MacBook Neo blush-silver keyboard deck and Touch ID key", fit: "cover" },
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
          fallbackPriceText: "Confirm current price",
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
          fallbackPriceText: "Confirm current price",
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
        { productSlug: "apple-35w-dual-usb-c-port-power-adapter", eyebrow: "Dual-Port Charging" },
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
          gallery: [
            { label: "Hero Display", src: "/products/colors/watch-s12/black-hero.jpg", alt: "Apple Watch Series 12 Black hero" },
            { label: "Studio Profile", src: "/products/colors/watch-s12/black-studio.jpg", alt: "Apple Watch Series 12 Black studio" },
            { label: "Crown & Case Macro", src: "/products/learn-more-editorial/watch-s12/crown-case-macro.jpg", alt: "Apple Watch Series 12 Jet Black knurled Digital Crown and case macro" },
          ],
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
          image: { src: "/products/learn-more-editorial/watch-s12/crown-case-macro.jpg", alt: "Macro close-up of Jet Black smartwatch anodized aluminum case and Digital Crown", fit: "cover" },
        },
        {
          id: "watch-workouts",
          label: "Workouts",
          eyebrow: "TRAINING METRICS",
          title: "Custom heart-rate zones, running metrics, and 50m swimproof durability.",
          copy: "Track morning runs in Cantonments, pool laps, and gym sessions with clear wide-angle OLED metrics visible even under direct midday sun.",
          metric: { value: "50m", label: "Water Resistance" },
          pills: ["Heart Rate Zones", "Swimproof", "Training Load", "Custom Workouts"],
          image: { src: "/products/learn-more-editorial/watch-s12/wrist-lifestyle.jpg", alt: "Runner wearing Jet Black smartwatch during golden-hour Accra coastal sunrise", fit: "cover" },
        },
        {
          id: "watch-bands",
          label: "Bands & Style",
          eyebrow: "INSTANT PERSONALIZATION",
          title: "Swap bands in seconds — from Sport Loop to Milanese.",
          copy: "Switch effortlessly between breathable athletic bands for workouts and refined woven or metallic straps for formal occasions and office days.",
          metric: { value: "80% in 30m", label: "Fast USB-C Charging" },
          pills: ["Sport Band", "Sport Loop", "Milanese Loop", "Fast Charge"],
          image: { src: "/products/learn-more-editorial/watch-s12/bands-flatlay.jpg", alt: "Interchangeable Milanese, braided, sport, and leather Apple Watch straps on pale limestone", fit: "cover" },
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
          fallbackPriceText: "Confirm current price",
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
          image: { src: "/products/learn-more-editorial/iphone-duo/folded-hand-lifestyle.jpg", alt: "Folded silver-titanium smartphone held one-handed in sunlit Accra lounge", fit: "cover", position: "center top" },
        },
        {
          id: "duo-open",
          label: "Widescreen Open",
          eyebrow: "DUAL-CANVAS WORKSPACE",
          title: "Run two full apps side by side.",
          copy: "Open iPhone Duo to compare invoices next to WhatsApp chats, sketch presentations, or watch cinema-grade widescreen video anywhere you travel.",
          metric: { value: "2 Apps", label: "Side-by-Side Split View" },
          pills: ["Drag & Drop", "Widescreen OLED", "Dual-Cell Battery"],
          image: { src: "/products/learn-more-editorial/iphone-duo/multitasking-desk.jpg", alt: "Space Black foldable smartphone opened flat on dark walnut workspace desk", fit: "cover" },
        },
        {
          id: "duo-flex",
          label: "Freestanding Flex",
          eyebrow: "MULTI-ANGLE HINGE",
          title: "Set it down for hands-free calls and stable photography.",
          copy: "The precision hinge holds steady at custom angles for hands-free FaceTime calls, Zoom meetings, and steady low-light time-lapse shots without a tripod.",
          metric: { value: "180°", label: "Precision Hinge Control" },
          pills: ["Hands-Free Calls", "Tabletop Tripod Mode", "Titanium Hinge Core"],
          image: { src: "/products/learn-more-editorial/iphone-duo/hinge-macro.jpg", alt: "Studio macro of satin titanium hinge spine on pale ice-blue mist", fit: "cover" },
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
          fallbackPriceText: "Confirm current price",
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
          fallbackPriceText: "Confirm current price",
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
          fallbackPriceText: "Confirm current price",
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
    finishShowcase: {
      eyebrow: "PRODUCT GALLERY",
      title: "Sculpted for tabletops, counters, and living rooms.",
      subtitle: "Swipe or use pagination dots to inspect Apple HomeView's brushed aluminum base, precision hinge, and modern Accra interiors.",
      tone: "light",
      buyPathOverride: "/shop/buy-home-view",
      buyLabelPrefix: "Reserve Apple HomeView in",
      finishes: [
        {
          name: "Silver Aluminum",
          swatchHex: "#dce0e4",
          description: "Domed recycled silver aluminum base with a 7-inch Liquid Retina display and precision tilt hinge.",
          image: "/products/story/homeview-studio-clean.png",
          alt: "Apple HomeView 7-inch display on brushed aluminum dome base",
          gallery: [
            { label: "Studio Front", src: "/products/story/homeview-studio-clean.png", alt: "Apple HomeView studio front view" },
            { label: "Precision Hinge Macro", src: "/products/learn-more-editorial/apple-home-view/base-hinge-macro.jpg", alt: "Apple HomeView brushed aluminum tilting hinge and dome macro" },
            { label: "Morning Kitchen", src: "/products/learn-more-editorial/apple-home-view/kitchen-morning.jpg", alt: "Apple HomeView on sunlit Accra limestone kitchen island" },
            { label: "Living Room", src: "/products/story/homeview-living-room.jpg", alt: "Apple HomeView in sunlit living room" },
          ],
          buyQueryColor: "Silver",
        },
      ],
    },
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
          image: { src: "/products/learn-more-editorial/apple-home-view/base-hinge-macro.jpg", alt: "Brushed silver aluminum tilting hinge and domed metallic base macro", fit: "cover" },
        },
        {
          id: "hv-living",
          label: "Morning Kitchen",
          eyebrow: "AMBIENT CONTROL",
          title: "Lights, climate, and cameras under one clean roof.",
          copy: "Adjust smart bulbs, trigger morning scenes, check compatible security cameras, and stream music with native support for Apple Home and Matter accessories.",
          metric: { value: "1 Dashboard", label: "Apple Home & Matter" },
          pills: ["Lighting Scenes", "Climate Sensors", "Camera Feeds", "Matter Ready"],
          image: { src: "/products/learn-more-editorial/apple-home-view/kitchen-morning.jpg", alt: "Apple HomeView resting on a warm sunlit limestone kitchen counter", fit: "cover" },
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
          image: { src: "/products/learn-more-editorial/gifts-they-will-love/audio-wearable-gift.jpg", alt: "Wireless earbuds case and jet-black smartwatch draped with champagne-gold ribbon on obsidian slate", fit: "cover" },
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
          image: { src: "/products/learn-more-editorial/watch-s12/closing-finishes.jpg", alt: "Apple Watch Series 12 trio available for trade-in and flexible gifting in Accra", fit: "cover" },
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
          image: { src: "/products/learn-more-editorial/ipad-air/creative-pencil-studio.jpg", alt: "Sky Blue iPad Air on sunlit oak studio desk with docked Apple Pencil", fit: "cover" },
        },
        {
          id: "ipad-keyboard",
          label: "Magic Keyboard",
          eyebrow: "LAPTOP VERSATILITY",
          title: "Floating cantilever typing with a built-in trackpad.",
          copy: "Snap magnetically into a responsive backlit keyboard with a 14-key function row, glass trackpad, and pass-through USB-C charging.",
          metric: { value: "14-Key", label: "Function Row + Trackpad" },
          pills: ["Cantilever Stand", "USB-C Pass-Through", "Responsive Trackpad"],
          image: { src: "/products/learn-more-editorial/ipad-air/keyboard-workspace.jpg", alt: "Starlight iPad Air floating on crisp white cantilevered Magic Keyboard on black studio stage", fit: "cover" },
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
          learnMorePath: "/ipad/ipad-a16",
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
          image: { src: "/products/learn-more-editorial/macbook-air/portability-travel-lifestyle.jpg", alt: "Starlight MacBook Air open on a sunlit travertine table in a modern Accra lounge", fit: "cover" },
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
          image: { src: "/products/learn-more-editorial/macbook-air/thin-profile-macro.jpg", alt: "Macro side edge of Sky Blue MacBook Air showcasing 5-pin MagSafe 3 and two USB-C ports", fit: "cover" },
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
          fallbackPriceText: "Confirm current price",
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
          fallbackPriceText: "Confirm current price",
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
        { productSlug: "apple-35w-dual-usb-c-port-power-adapter", eyebrow: "Dual-Device Adapter" },
        { productSlug: "magic-mouse", eyebrow: "Precision Wireless Mouse" },
        { productSlug: "airpods-pro-3", eyebrow: "Focus Audio", fallbackImage: "/products/story/airpods-pro-3-case-studio.jpg" },
      ],
    },
  },

  // 9. AirPods Pro 3 (/airpods/airpods-pro-3)
  "airpods-pro-3": {
    finishShowcase: {
      eyebrow: "PRODUCT GALLERY",
      title: "Precision acoustic engineering from every angle.",
      subtitle: "Explore the earbuds, MagSafe USB-C Charging Case, and dark acoustic macro profile.",
      tone: "light",
      buyPathOverride: "/shop/buy-airpods/airpods-pro-3",
      buyLabelPrefix: "Buy AirPods Pro 3 in",
      finishes: [
        {
          name: "White",
          swatchHex: "#f5f5f7",
          description: "Iconic sculpted white acoustic enclosure with five silicone ear-tip sizes and USB-C MagSafe case.",
          image: "/products/story/airpods-pro-3-apple.jpg",
          alt: "AirPods Pro 3 earbuds and MagSafe Charging Case",
          gallery: [
            { label: "Earbuds & Case", src: "/products/story/airpods-pro-3-apple.jpg", alt: "AirPods Pro 3 earbuds above open case" },
            { label: "Acoustic Vent & Fit Macro", src: "/products/learn-more-editorial/airpods-pro-3/eartip-acoustic-macro.jpg", alt: "AirPods Pro 3 precision acoustic vents and translucent silicone ear tips macro" },
            { label: "MagSafe USB-C Case", src: "/products/story/airpods-pro-3-case-studio.jpg", alt: "AirPods Pro 3 MagSafe Charging Case and braided USB-C cable" },
            { label: "Dark Acoustic Profile", src: "/products/story/airpods-pro-3-anc-dark.jpg", alt: "AirPods Pro 3 dark studio acoustic detail" },
          ],
          buyQueryColor: "White",
        },
      ],
    },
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
          image: { src: "/products/learn-more-editorial/airpods-pro-3/eartip-acoustic-macro.jpg", alt: "Macro close-up of glossy pure-white AirPods Pro 3 acoustic mesh and soft silicone ear tips", fit: "cover" },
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
          fallbackPriceText: "Confirm current price",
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

  // =========================================================================
  // SECONDARY LEARN MORE DESTINATIONS (COMPLETE WEBSITE-WIDE COVERAGE)
  // =========================================================================

  // 10. iPhone 18 Pro (/iphone/iphone-18-pro)
  "iphone-18-pro": {
    finishShowcase: {
      eyebrow: "GRADE 5 TITANIUM FINISHES",
      title: "Four precision titanium expressions.",
      subtitle: "Compare front, studio, and Pro camera plateau views for each titanium finish.",
      tone: "ink",
      buyPathOverride: "/shop/buy-iphone/iphone-18-pro",
      buyLabelPrefix: "Buy iPhone 18 Pro in",
      finishes: [
        {
          name: "Deep Burgundy",
          swatchHex: "#5a1f2c",
          description: "Rich physical vapor-deposited burgundy titanium with matching matte glass back.",
          image: "/products/colors/iphone-18-pro/deep-burgundy-studio.jpg",
          alt: "iPhone 18 Pro in Deep Burgundy",
          gallery: [
            { label: "Studio View", src: "/products/colors/iphone-18-pro/deep-burgundy-studio.jpg", alt: "iPhone 18 Pro Deep Burgundy studio" },
            { label: "Camera Detail", src: "/products/colors/iphone-18-pro/deep-burgundy-camera.jpg", alt: "iPhone 18 Pro Deep Burgundy camera plateau" },
            { label: "Front & Back", src: "/products/story/iphone-18-pro-supplied-burgundy-front-back.jpg", alt: "iPhone 18 Pro Deep Burgundy front and back" },
          ],
        },
        {
          name: "Space Black",
          swatchHex: "#1c1c1e",
          description: "Deep satin black titanium sculpted for an understated pro silhouette.",
          image: "/products/colors/iphone-18-pro/space-black-studio.jpg",
          alt: "iPhone 18 Pro in Space Black",
          gallery: [
            { label: "Studio View", src: "/products/colors/iphone-18-pro/space-black-studio.jpg", alt: "iPhone 18 Pro Space Black studio" },
            { label: "Camera Detail", src: "/products/colors/iphone-18-pro/space-black-camera.jpg", alt: "iPhone 18 Pro Space Black camera plateau" },
            { label: "Rear Profile", src: "/products/colors/iphone-18-pro-space-black.png", alt: "iPhone 18 Pro Space Black rear profile" },
          ],
        },
        {
          name: "Natural Titanium",
          swatchHex: "#b8b3aa",
          description: "Raw brushed metallic warmth celebrating pure aerospace titanium.",
          image: "/products/colors/iphone-18-pro/natural-titanium-studio.jpg",
          alt: "iPhone 18 Pro in Natural Titanium",
          gallery: [
            { label: "Studio View", src: "/products/colors/iphone-18-pro/natural-titanium-studio.jpg", alt: "iPhone 18 Pro Natural Titanium studio" },
            { label: "Camera Detail", src: "/products/colors/iphone-18-pro/natural-titanium-camera.jpg", alt: "iPhone 18 Pro Natural Titanium camera plateau" },
            { label: "Front Display", src: "/products/story/iphone-18-pro-supplied-silver-front.jpg", alt: "iPhone 18 Pro Natural Titanium front display" },
          ],
        },
        {
          name: "Light Blue",
          swatchHex: "#9db7cc",
          description: "Cool silver-blue titanium sheen paired with textured matte glass.",
          image: "/products/colors/iphone-18-pro/light-blue-studio.jpg",
          alt: "iPhone 18 Pro in Light Blue",
          gallery: [
            { label: "Studio View", src: "/products/colors/iphone-18-pro/light-blue-studio.jpg", alt: "iPhone 18 Pro Light Blue studio" },
            { label: "Camera Detail", src: "/products/colors/iphone-18-pro/light-blue-camera.jpg", alt: "iPhone 18 Pro Light Blue camera plateau" },
            { label: "Front & Back", src: "/products/story/iphone-18-pro-supplied-blue-front-back.jpg", alt: "iPhone 18 Pro Light Blue front and back" },
          ],
        },
      ],
    },
    featureTabs: {
      eyebrow: "PRO ARCHITECTURE",
      title: "Engineered from titanium rail to optical plateau.",
      tone: "light",
      tabs: [
        {
          id: "ip18p-camera",
          label: "48MP Pro Camera",
          eyebrow: "TRIPLE PRO OPTICS",
          title: "Macro clarity to 5× optical Telephoto reach.",
          copy: "Capture crisp low-light detail, ProRAW stills, and cinema-grade ProRes video with 2nd-generation sensor-shift stabilization.",
          metric: { value: "5× Optical", label: "Periscope Telephoto" },
          pills: ["48MP Fusion", "Ultra Wide Macro", "ProRes Log"],
          image: { src: "/products/colors/iphone-18-pro/deep-burgundy-camera.jpg", alt: "iPhone 18 Pro triple camera system" },
        },
        {
          id: "ip18p-silicon",
          label: "A19 Pro Silicon",
          eyebrow: "3NM PERFORMANCE",
          title: "Built for sustained speed and Apple Intelligence.",
          copy: "Hardware-accelerated ray tracing and a 16-core Neural Engine deliver smooth gaming, video rendering, and on-device AI tools.",
          metric: { value: "3nm", label: "Pro Silicon Architecture" },
          pills: ["6-Core GPU", "16-Core Neural Engine", "All-Day Efficiency"],
          image: { src: "/products/campaigns/iphone-18-pro-chip-a19.jpg", alt: "A19 Pro 3nm chip architecture with gold and blue circuit traces", fit: "cover" },
        },
        {
          id: "ip18p-display",
          label: "Super Retina XDR",
          eyebrow: "PROMOTION 120HZ",
          title: "Ultra-thin borders and 2500 nits outdoor brilliance.",
          copy: "Adaptive 1Hz–120Hz refresh rates make scrolling silky smooth while keeping Always-On glanceability power efficient.",
          metric: { value: "120Hz", label: "Adaptive ProMotion OLED" },
          pills: ["Always-On Display", "Ceramic Shield", "HDR10 & Dolby Vision"],
          image: { src: "/products/story/iphone-18-pro-supplied-silver-front.jpg", alt: "iPhone 18 Pro display" },
        },
      ],
    },
  },

  // 11. iPhone Air (/iphone/iphone-air)
  "iphone-air": {
    finishShowcase: {
      eyebrow: "FEATHERLIGHT FINISHES",
      title: "Four refined finishes in our slimmest frame.",
      subtitle: "Explore front, side-profile, and studio views for every iPhone Air finish.",
      tone: "light",
      buyPathOverride: "/shop/buy-iphone/iphone-air",
      buyLabelPrefix: "Buy iPhone Air in",
      finishes: [
        {
          name: "Sky Blue",
          swatchHex: "#a7c4dc",
          image: "/products/colors/iphone-air/sky-blue-hero.webp",
          alt: "iPhone Air in Sky Blue",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-air/sky-blue-hero.webp", alt: "iPhone Air Sky Blue hero" },
            { label: "Ultra-Thin Profile", src: "/products/colors/iphone-air/sky-blue-side.webp", alt: "iPhone Air Sky Blue side" },
            { label: "Studio View", src: "/products/colors/iphone-air/sky-blue-studio.jpg", alt: "iPhone Air Sky Blue studio" },
          ],
        },
        {
          name: "Cloud White",
          swatchHex: "#f3f4f6",
          image: "/products/colors/iphone-air/cloud-white-hero.webp",
          alt: "iPhone Air in Cloud White",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-air/cloud-white-hero.webp", alt: "iPhone Air Cloud White hero" },
            { label: "Ultra-Thin Profile", src: "/products/colors/iphone-air/cloud-white-side.webp", alt: "iPhone Air Cloud White side" },
            { label: "Studio View", src: "/products/colors/iphone-air/cloud-white-studio.jpg", alt: "iPhone Air Cloud White studio" },
          ],
        },
        {
          name: "Space Black",
          swatchHex: "#1c1c1e",
          image: "/products/colors/iphone-air/space-black-hero.webp",
          alt: "iPhone Air in Space Black",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-air/space-black-hero.webp", alt: "iPhone Air Space Black hero" },
            { label: "Ultra-Thin Profile", src: "/products/colors/iphone-air/space-black-side.webp", alt: "iPhone Air Space Black side" },
            { label: "Studio View", src: "/products/colors/iphone-air/space-black-studio.jpg", alt: "iPhone Air Space Black studio" },
          ],
        },
        {
          name: "Light Gold",
          swatchHex: "#e6d6bc",
          image: "/products/colors/iphone-air/light-gold-hero.webp",
          alt: "iPhone Air in Light Gold",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-air/light-gold-hero.webp", alt: "iPhone Air Light Gold hero" },
            { label: "Ultra-Thin Profile", src: "/products/colors/iphone-air/light-gold-side.webp", alt: "iPhone Air Light Gold side" },
            { label: "Studio View", src: "/products/colors/iphone-air/light-gold-studio.jpg", alt: "iPhone Air Light Gold studio" },
          ],
        },
      ],
    },
    featureTabs: {
      eyebrow: "ULTRA-THIN ENGINEERING",
      title: "Paper-thin titanium crafted for effortless daily mobility.",
      tone: "light",
      tabs: [
        {
          id: "ipair-frame",
          label: "Ultra-Thin Frame",
          eyebrow: "FEATHERLIGHT TITANIUM",
          title: "Remarkably thin profile with rigid structural strength.",
          copy: "Precision-machined titanium edges and Ceramic Shield glass make iPhone Air effortless to pocket and hold all day.",
          metric: { value: "Ultra-Thin", label: "Titanium Frame" },
          pills: ["Ceramic Shield", "Featherlight Feel", "Precision Rails"],
          image: { src: "/products/colors/iphone-air/sky-blue-side.webp", alt: "iPhone Air Sky Blue ultra-thin side profile", fit: "cover" },
        },
        {
          id: "ipair-camera",
          label: "48MP Fusion",
          eyebrow: "SINGLE-LENS VERSATILITY",
          title: "Crisp 48MP Fusion photography with 2x optical-quality zoom.",
          copy: "Capture vivid daytime portraits, sharp architecture, and smooth 4K Dolby Vision video without pocket bulk.",
          pills: ["48MP Fusion", "2x Telephoto Crop", "4K Dolby Vision"],
          image: { src: "/products/colors/iphone-air/light-gold-side.webp", alt: "iPhone Air Light Gold rear camera plateau", fit: "cover" },
        },
        {
          id: "ipair-display",
          label: "ProMotion OLED",
          eyebrow: "BRIGHT OUTDOOR CLARITY",
          title: "Smooth 120Hz scrolling built for bright Accra daylight.",
          copy: "Super Retina XDR brightness pairs with MagSafe accessories and all-day Apple Silicon efficiency.",
          pills: ["ProMotion 120Hz", "MagSafe Ready", "Apple Intelligence"],
          image: { src: "/products/colors/iphone-air/cloud-white-hero.webp", alt: "iPhone Air Cloud White display and rear view", fit: "cover" },
        },
      ],
    },
  },

  // 12. iPhone 17 (/iphone/iphone-17)
  "iphone-17": {
    finishShowcase: {
      eyebrow: "FIVE VIBRANT FINISHES",
      title: "Pick the iPhone 17 that fits your style.",
      tone: "light",
      buyPathOverride: "/shop/buy-iphone/iphone-17",
      buyLabelPrefix: "Buy iPhone 17 in",
      finishes: [
        {
          name: "Mist Blue",
          swatchHex: "#9dbad5",
          image: "/products/colors/iphone-17/mist-blue-hero.webp",
          alt: "iPhone 17 in Mist Blue",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-17/mist-blue-hero.webp", alt: "iPhone 17 Mist Blue" },
            { label: "Rear & Side", src: "/products/colors/iphone-17/mist-blue-rear.webp", alt: "iPhone 17 Mist Blue rear" },
            { label: "Studio View", src: "/products/colors/iphone-17/mist-blue-studio.jpg", alt: "iPhone 17 Mist Blue studio" },
          ],
        },
        {
          name: "Sage",
          swatchHex: "#9fb3a1",
          image: "/products/colors/iphone-17/sage-hero.webp",
          alt: "iPhone 17 in Sage",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-17/sage-hero.webp", alt: "iPhone 17 Sage" },
            { label: "Rear & Side", src: "/products/colors/iphone-17/sage-rear.webp", alt: "iPhone 17 Sage rear" },
            { label: "Studio View", src: "/products/colors/iphone-17/sage-studio.jpg", alt: "iPhone 17 Sage studio" },
          ],
        },
        {
          name: "Lavender",
          swatchHex: "#c9badb",
          image: "/products/colors/iphone-17/lavender-hero.webp",
          alt: "iPhone 17 in Lavender",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-17/lavender-hero.webp", alt: "iPhone 17 Lavender" },
            { label: "Rear & Side", src: "/products/colors/iphone-17/lavender-rear.webp", alt: "iPhone 17 Lavender rear" },
            { label: "Studio View", src: "/products/colors/iphone-17/lavender-studio.jpg", alt: "iPhone 17 Lavender studio" },
          ],
        },
        {
          name: "White",
          swatchHex: "#f5f5f7",
          image: "/products/colors/iphone-17/white-hero.webp",
          alt: "iPhone 17 in White",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-17/white-hero.webp", alt: "iPhone 17 White" },
            { label: "Rear & Side", src: "/products/colors/iphone-17/white-rear.webp", alt: "iPhone 17 White rear" },
            { label: "Studio View", src: "/products/colors/iphone-17/white-studio.jpg", alt: "iPhone 17 White studio" },
          ],
        },
        {
          name: "Black",
          swatchHex: "#1d1d1f",
          image: "/products/colors/iphone-17/black-hero.webp",
          alt: "iPhone 17 in Black",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-17/black-hero.webp", alt: "iPhone 17 Black" },
            { label: "Rear & Side", src: "/products/colors/iphone-17/black-rear.webp", alt: "iPhone 17 Black rear" },
            { label: "Studio View", src: "/products/colors/iphone-17/black-studio.jpg", alt: "iPhone 17 Black studio" },
          ],
        },
      ],
    },
    featureTabs: {
      eyebrow: "EVERYDAY FLAGSHIP",
      title: "120Hz ProMotion clarity and 48MP Dual Fusion cameras.",
      tone: "light",
      tabs: [
        {
          id: "ip17-display",
          label: "ProMotion 120Hz",
          eyebrow: "SUPER RETINA XDR",
          title: "Silky-smooth scrolling and vivid Always-On glanceability.",
          copy: "Adaptive refresh rates scale smoothly from static reading to fast gameplay while protecting battery endurance.",
          metric: { value: "120Hz", label: "Adaptive ProMotion" },
          pills: ["Always-On Display", "Ceramic Shield", "HDR Clarity"],
          image: { src: "/products/colors/iphone-17/mist-blue-hero.webp", alt: "iPhone 17 Mist Blue display clarity", fit: "cover" },
        },
        {
          id: "ip17-cameras",
          label: "Dual Fusion 48MP",
          eyebrow: "MAIN + ULTRA WIDE",
          title: "Sharp detail across sweeping landscapes, macro, and portraits.",
          copy: "Dual 48MP sensors and a Center Stage front camera make everyday photography effortless from morning to night.",
          pills: ["48MP Main", "48MP Ultra Wide", "Center Stage Front"],
          image: { src: "/products/colors/iphone-17/sage-rear.webp", alt: "iPhone 17 Sage 48MP Dual Fusion camera lenses", fit: "cover" },
        },
        {
          id: "ip17-power",
          label: "All-Day Endurance",
          eyebrow: "USB-C & MAGSAFE",
          title: "Fast charging and unlocked Ghana 4G/5G connectivity.",
          copy: "Snap onto MagSafe chargers or top up quickly over USB-C with seamless eSIM and physical SIM support.",
          pills: ["USB-C Fast Charge", "MagSafe Wireless", "Factory Unlocked"],
          image: { src: "/products/colors/iphone-17/black-rear.webp", alt: "iPhone 17 Black rear glass and frame", fit: "cover" },
        },
      ],
    },
  },

  // 13. iPhone 16 (/iphone/iphone-16)
  "iphone-16": {
    finishShowcase: {
      eyebrow: "COLOR-INFUSED GLASS",
      title: "Five expressive iPhone 16 finishes.",
      tone: "light",
      buyPathOverride: "/shop/buy-iphone/iphone-16",
      buyLabelPrefix: "Buy iPhone 16 in",
      finishes: [
        {
          name: "Ultramarine",
          swatchHex: "#5568d8",
          image: "/products/colors/iphone-16/ultramarine-hero.jpg",
          alt: "iPhone 16 in Ultramarine",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-16/ultramarine-hero.jpg", alt: "iPhone 16 Ultramarine" },
            { label: "Rear & Side", src: "/products/colors/iphone-16/ultramarine-rear.jpg", alt: "iPhone 16 Ultramarine rear" },
            { label: "Studio View", src: "/products/colors/iphone-16/ultramarine-studio.jpg", alt: "iPhone 16 Ultramarine studio" },
          ],
        },
        {
          name: "Teal",
          swatchHex: "#6ba39e",
          image: "/products/colors/iphone-16/teal-hero.webp",
          alt: "iPhone 16 in Teal",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-16/teal-hero.webp", alt: "iPhone 16 Teal" },
            { label: "Rear & Side", src: "/products/colors/iphone-16/teal-rear.webp", alt: "iPhone 16 Teal rear" },
            { label: "Studio View", src: "/products/colors/iphone-16/teal-studio.jpg", alt: "iPhone 16 Teal studio" },
          ],
        },
        {
          name: "Pink",
          swatchHex: "#e39dc4",
          image: "/products/colors/iphone-16/pink-hero.webp",
          alt: "iPhone 16 in Pink",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-16/pink-hero.webp", alt: "iPhone 16 Pink" },
            { label: "Rear & Side", src: "/products/colors/iphone-16/pink-rear.webp", alt: "iPhone 16 Pink rear" },
            { label: "Studio View", src: "/products/colors/iphone-16/pink-studio.jpg", alt: "iPhone 16 Pink studio" },
          ],
        },
        {
          name: "White",
          swatchHex: "#f5f5f7",
          image: "/products/colors/iphone-16/white-hero.webp",
          alt: "iPhone 16 in White",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-16/white-hero.webp", alt: "iPhone 16 White" },
            { label: "Rear & Side", src: "/products/colors/iphone-16/white-rear.webp", alt: "iPhone 16 White rear" },
            { label: "Studio View", src: "/products/colors/iphone-16/white-studio.jpg", alt: "iPhone 16 White studio" },
          ],
        },
        {
          name: "Black",
          swatchHex: "#1d1d1f",
          image: "/products/colors/iphone-16/black-hero.webp",
          alt: "iPhone 16 in Black",
          gallery: [
            { label: "Front & Back", src: "/products/colors/iphone-16/black-hero.webp", alt: "iPhone 16 Black" },
            { label: "Rear & Side", src: "/products/colors/iphone-16/black-rear.webp", alt: "iPhone 16 Black rear" },
            { label: "Studio View", src: "/products/colors/iphone-16/black-studio.jpg", alt: "iPhone 16 Black studio" },
          ],
        },
      ],
    },
    featureTabs: {
      eyebrow: "SMART CAPABILITY",
      title: "A18 silicon, tactile Camera Control, and color-infused durability.",
      tone: "light",
      tabs: [
        {
          id: "ip16-control",
          label: "Camera Control",
          eyebrow: "TACTILE PRECISION",
          title: "Launch the camera and slide zoom or exposure in one press.",
          copy: "Flush capacitive and force-sensing hardware along the frame puts framing controls right beneath your finger.",
          metric: { value: "48MP", label: "Fusion Camera + 2× Telephoto" },
          pills: ["Camera Control", "Photographic Styles", "Ultra Wide Macro"],
          image: { src: "/products/colors/iphone-16/ultramarine-rear.jpg", alt: "iPhone 16 Ultramarine Camera Control side button and vertical lenses", fit: "cover" },
        },
        {
          id: "ip16-silicon",
          label: "A18 Chip",
          eyebrow: "APPLE INTELLIGENCE READY",
          title: "Fast, cool everyday speed for apps, games, and on-device AI.",
          copy: "A18 delivers smooth graphics, Writing Tools, Clean Up photo edits, and dependable all-day battery life.",
          pills: ["Apple A18", "Action Button", "All-Day Battery"],
          image: { src: "/products/colors/iphone-16/teal-rear.webp", alt: "iPhone 16 Teal color-infused glass rear", fit: "cover" },
        },
        {
          id: "ip16-durability",
          label: "Color-Infused Glass",
          eyebrow: "BUILT FOR EVERY DAY",
          title: "Aerospace aluminum, Ceramic Shield, and IP68 protection.",
          copy: "Available in both Brand New sealed and inspected UK Used editions backed by Buy & Sell GH Accra.",
          pills: ["IP68 Water Resistance", "Ceramic Shield", "USB-C + MagSafe"],
          image: { src: "/products/colors/iphone-16/pink-rear.webp", alt: "iPhone 16 Pink color-infused glass and aluminum frame", fit: "cover" },
        },
      ],
    },
  },

  // 14. iPhone 16e (/iphone/iphone-16e)
  "iphone-16e": {
    finishShowcase: {
      eyebrow: "CLEAN MATTE FINISHES",
      title: "Timeless Matte Black and White.",
      tone: "light",
      buyPathOverride: "/shop/buy-iphone/iphone-16e",
      buyLabelPrefix: "Buy iPhone 16e in",
      finishes: [
        { name: "Black", swatchHex: "#1d1d1f", image: "/products/colors/iphone-16e/black-studio.jpg", alt: "iPhone 16e in Black" },
        { name: "White", swatchHex: "#f5f5f7", image: "/products/colors/iphone-16e/white-studio.jpg", alt: "iPhone 16e in White" },
      ],
    },
    featureTabs: {
      eyebrow: "MODERN ESSENTIALS",
      title: "Everything you love in a modern OLED iPhone.",
      tone: "light",
      tabs: [
        {
          id: "ip16e-camera",
          label: "48MP 2-in-1 Camera",
          eyebrow: "FUSION + 2× TELEPHOTO",
          title: "Two versatile lenses integrated into one clean rear camera.",
          copy: "Shoot crisp 48MP high-resolution photos or zoom cleanly at 2x optical quality without extra hardware complexity.",
          metric: { value: "48MP", label: "2-in-1 Fusion Sensor" },
          pills: ["2× Optical-Quality Zoom", "Night Mode", "4K Dolby Vision"],
          image: { src: "/products/colors/iphone-16e/black-studio.jpg", alt: "iPhone 16e Matte Black 48MP Fusion camera" },
        },
        {
          id: "ip16e-display",
          label: "Super Retina XDR",
          eyebrow: "6.1-INCH OLED",
          title: "Edge-to-edge clarity with Face ID and Action Button.",
          copy: "Crisp OLED contrast and Ceramic Shield glass keep reading, messaging, and streaming vibrant all day.",
          pills: ["6.1-inch OLED", "Face ID Security", "Action Button"],
          image: { src: "/products/colors/iphone-16e/white-studio.jpg", alt: "iPhone 16e White OLED front and matte rear" },
        },
        {
          id: "ip16e-battery",
          label: "USB-C Endurance",
          eyebrow: "ALL-DAY STAMINA",
          title: "Long-lasting battery efficiency with universal USB-C.",
          copy: "Power through full work and campus days in Accra with fast USB-C top-ups and years of iOS updates.",
          pills: ["All-Day Battery", "USB-C Convenience", "Factory Unlocked"],
          image: { src: "/products/iphone-redesign/essentials-charging-clean.png", alt: "USB-C and wireless charging essentials for iPhone 16e" },
        },
      ],
    },
  },

  // 15. MacBook Pro (/mac/macbook-pro)
  "macbook-pro": {
    finishShowcase: {
      eyebrow: "14-INCH & 16-INCH WORKSTATIONS",
      title: "Space Black and Silver — built for serious work.",
      subtitle: "Toggle between 14-inch mobility and 16-inch studio power, then pick your finish.",
      tone: "ink",
      sizeOptions: ["14-inch", "16-inch"],
      buyPathOverride: "/shop/buy-mac/macbook-pro",
      buyLabelPrefix: "Configure MacBook Pro in",
      finishes: [
        {
          name: "Space Black",
          swatchHex: "#202124",
          description: "Breakthrough anodization seal that reduces fingerprints across heavy studio days.",
          image: "/products/colors/macbook-pro/space-black-14-studio.jpg",
          alt: "MacBook Pro in Space Black",
          sizeImages: {
            "14-inch": { src: "/products/colors/macbook-pro/space-black-14-studio.jpg", alt: "MacBook Pro 14-inch in Space Black" },
            "16-inch": { src: "/products/colors/macbook-pro/space-black-16-studio.jpg", alt: "MacBook Pro 16-inch in Space Black" },
          },
          gallery: [
            { label: "Studio View", src: "/products/colors/macbook-pro/space-black-14-studio.jpg", alt: "MacBook Pro Space Black studio" },
            { label: "Open Display", src: "/products/colors/macbook-pro/space-black-open.webp", alt: "MacBook Pro Space Black open" },
            { label: "Closed Lid", src: "/products/colors/macbook-pro/space-black-lid.webp", alt: "MacBook Pro Space Black lid" },
          ],
        },
        {
          name: "Silver",
          swatchHex: "#d9dce0",
          description: "Classic precision-machined 100% recycled aluminum in studio silver.",
          image: "/products/colors/macbook-pro/silver-14-studio.jpg",
          alt: "MacBook Pro in Silver",
          sizeImages: {
            "14-inch": { src: "/products/colors/macbook-pro/silver-14-studio.jpg", alt: "MacBook Pro 14-inch in Silver" },
            "16-inch": { src: "/products/colors/macbook-pro/silver-16-studio.jpg", alt: "MacBook Pro 16-inch in Silver" },
          },
          gallery: [
            { label: "Studio View", src: "/products/colors/macbook-pro/silver-14-studio.jpg", alt: "MacBook Pro Silver studio" },
            { label: "Open Display", src: "/products/colors/macbook-pro/silver-open.webp", alt: "MacBook Pro Silver open" },
            { label: "Closed Lid", src: "/products/colors/macbook-pro/silver-lid.webp", alt: "MacBook Pro Silver lid" },
          ],
        },
      ],
    },
    featureTabs: {
      eyebrow: "PRO WORKFLOWS",
      title: "Uncompromised display, compute, and ports.",
      tone: "light",
      tabs: [
        {
          id: "mbp-xdr",
          label: "Liquid Retina XDR",
          eyebrow: "1600 NITS PEAK HDR",
          title: "Reference-grade contrast with 120Hz ProMotion.",
          copy: "Mini-LED precision delivers 1,000,000:1 contrast and P3 wide color for colorists, photographers, and UI designers.",
          metric: { value: "1600 nits", label: "Peak HDR Brightness" },
          pills: ["120Hz ProMotion", "1000 nits Sustained", "True Tone"],
          image: { src: "/products/colors/macbook-pro/space-black-open.webp", alt: "MacBook Pro Space Black Liquid Retina XDR display", fit: "cover" },
        },
        {
          id: "mbp-ports",
          label: "Pro Connectivity",
          eyebrow: "ZERO DONGLES",
          title: "Thunderbolt, HDMI 8K, SDXC, and MagSafe 3.",
          copy: "Ingest footage straight from camera SD cards, drive multiple high-res monitors, and fast-charge via MagSafe 3.",
          metric: { value: "Up to 24h", label: "Longest Mac Battery Life" },
          pills: ["Thunderbolt 4 / 5", "HDMI Port", "SDXC Slot", "MagSafe 3"],
          image: { src: "/products/colors/accessories/magsafe3-cable-space-black-main.jpg", alt: "MacBook Pro Space Black braided MagSafe 3 cable" },
        },
        {
          id: "mbp-ecosystem",
          label: "Mac + iPhone",
          eyebrow: "CONTINUITY",
          title: "Seamless handoff across your entire studio.",
          copy: "Mirror your iPhone right on your Mac desktop, copy-paste across devices, and transfer raw footage instantly over AirDrop.",
          pills: ["iPhone Mirroring", "Universal Clipboard", "Sidecar with iPad"],
          image: { src: "/products/mac-redesign/eco-mac-iphone.webp", alt: "MacBook Pro paired with iPhone" },
        },
      ],
    },
  },

  // 16. Mac mini (/mac-mini)
  "mac-mini": {
    finishShowcase: {
      eyebrow: "PRODUCT GALLERY",
      title: "Five inches square. Built for every Accra studio desk.",
      subtitle: "Swipe or select thumbnails to inspect the front USB-C ports, compact silhouette, and desktop setup.",
      tone: "light",
      buyPathOverride: "/shop/buy-mac/mac-mini",
      buyLabelPrefix: "Pre-order Mac mini in",
      finishes: [
        {
          name: "Silver",
          swatchHex: "#d6d8dc",
          description: "Precision-machined 100% recycled silver aluminum desktop enclosure.",
          image: "/products/mac-redesign/lineup-mac-mini.webp",
          alt: "Mac mini in Silver",
          gallery: [
            { label: "Studio Silhouette", src: "/products/mac-redesign/lineup-mac-mini.webp", alt: "Mac mini compact studio silhouette" },
            { label: "Front USB-C Ports", src: "/products/homepage/mac-mini-device.jpg", alt: "Mac mini front USB-C and audio ports" },
            { label: "Desktop Pairing", src: "/products/mac-redesign/essentials-desktop-studio.webp", alt: "Mac mini paired with Magic Keyboard and accessories" },
          ],
          buyQueryColor: "Silver",
        },
      ],
    },
    featureTabs: {
      eyebrow: "5×5 INCH DESKTOP",
      title: "Compact footprint. Full Apple Silicon muscle.",
      tone: "light",
      tabs: [
        {
          id: "mini-io",
          label: "Front & Rear I/O",
          eyebrow: "BUILT FOR YOUR DESK",
          title: "Easy-reach front USB-C plus rear Thunderbolt & HDMI.",
          copy: "Plug in SSDs and headphones up front while keeping monitor, Ethernet, and power cables tucked neatly behind your desk.",
          metric: { value: "5 × 5 in", label: "Recycled Aluminum Enclosure" },
          pills: ["2× Front USB-C", "3× Rear Thunderbolt", "HDMI & Ethernet"],
          image: { src: "/products/homepage/mac-mini-device.jpg", alt: "Mac mini front USB-C ports" },
        },
        {
          id: "mini-displays",
          label: "Multi-Display",
          eyebrow: "EXPANSIVE CANVAS",
          title: "Drive up to three external displays simultaneously.",
          copy: "Pair Mac mini with your preferred studio monitors, Magic Keyboard, and Magic Trackpad for a tailored Accra workstation.",
          metric: { value: "Up to 3", label: "External Displays" },
          pills: ["Bring Your Own Monitor", "Whisper-Quiet Cooling", "Apple Intelligence"],
          image: { src: "/products/mac-redesign/lineup-mac-mini.webp", alt: "Mac mini desktop setup" },
        },
        {
          id: "mini-accessories",
          label: "Desktop Kit",
          eyebrow: "COMPLETE YOUR SETUP",
          title: "Pair with genuine Magic Keyboard, Mouse, and Trackpad.",
          copy: "Add Touch ID authentication and precision Multi-Touch gestures with genuine Apple peripherals stocked in Accra.",
          pills: ["Magic Keyboard Touch ID", "Magic Mouse", "Magic Trackpad"],
          image: { src: "/products/mac-redesign/essentials-desktop-studio.webp", alt: "Apple desktop studio accessories" },
        },
      ],
    },
  },

  // 17. iPad Pro (/ipad/ipad-pro)
  "ipad-pro": {
    finishShowcase: {
      eyebrow: "11-INCH & 13-INCH ULTRA RETINA XDR",
      title: "5.1 mm thin in Space Black and Silver.",
      subtitle: "Compare 11-inch and 13-inch sizes across both anodized aluminum finishes.",
      tone: "ink",
      sizeOptions: ["11-inch", "13-inch"],
      buyPathOverride: "/shop/buy-ipad/ipad-pro",
      buyLabelPrefix: "Configure iPad Pro in",
      finishes: [
        {
          name: "Space Black",
          swatchHex: "#1f2023",
          description: "Deep anodized Space Black framing the Tandem OLED Ultra Retina XDR display.",
          image: "/products/colors/ipad-pro/space-black-11-m4.jpg",
          alt: "iPad Pro in Space Black",
          sizeImages: {
            "11-inch": { src: "/products/colors/ipad-pro/space-black-11-m4.jpg", alt: "iPad Pro 11-inch in Space Black" },
            "13-inch": { src: "/products/colors/ipad-pro/space-black-13-m5.jpg", alt: "iPad Pro 13-inch in Space Black" },
          },
        },
        {
          name: "Silver",
          swatchHex: "#dce0e4",
          description: "Bright precision-machined recycled aluminum in classic Silver.",
          image: "/products/colors/ipad-pro/silver-11-m4.jpg",
          alt: "iPad Pro in Silver",
          sizeImages: {
            "11-inch": { src: "/products/colors/ipad-pro/silver-11-m4.jpg", alt: "iPad Pro 11-inch in Silver" },
            "13-inch": { src: "/products/colors/ipad-pro/silver-13-m5.jpg", alt: "iPad Pro 13-inch in Silver" },
          },
        },
      ],
    },
    featureTabs: {
      eyebrow: "THINPOSSIBLE ENGINEERING",
      title: "Tandem OLED, M-series silicon, and pro accessories.",
      tone: "light",
      tabs: [
        {
          id: "ipadp-oled",
          label: "Tandem OLED",
          eyebrow: "ULTRA RETINA XDR",
          title: "2,000,000:1 contrast and 1600 nits peak HDR.",
          copy: "Dual-layer OLED architecture delivers sub-millisecond pixel precision, true blacks, and fluid 120Hz ProMotion.",
          metric: { value: "5.1 mm", label: "Thinnest Apple Product Ever" },
          pills: ["Tandem OLED", "120Hz ProMotion", "True Tone"],
          image: { src: "/products/colors/ipad-pro/space-black-13-m5.jpg", alt: "iPad Pro 13-inch Tandem OLED in Space Black" },
        },
        {
          id: "ipadp-pencil",
          label: "Apple Pencil Pro",
          eyebrow: "CREATIVE PRECISION",
          title: "Squeeze, barrel roll, and subtle haptic feedback.",
          copy: "Switch brushes, rotate calligraphic pens naturally, and snap magnetically to the side to charge.",
          pills: ["Barrel Roll", "Squeeze Palette", "Haptic Engine", "Find My"],
          image: { src: "/products/ipad-redesign/essentials-apple-pencil.webp", alt: "Apple Pencil Pro" },
        },
        {
          id: "ipadp-kb",
          label: "Magic Keyboard",
          eyebrow: "ALUMINUM PALM REST",
          title: "Laptop-grade typing with haptic glass trackpad.",
          copy: "A floating cantilever design with a 14-key function row and USB-C pass-through transforms iPad Pro into a portable studio.",
          pills: ["14-Key Function Row", "Haptic Trackpad", "USB-C Pass-Through"],
          image: { src: "/products/colors/accessories/magic-keyboard-ipad-black-angled.jpg", alt: "iPad Pro black aluminum Magic Keyboard" },
        },
      ],
    },
  },

  // 18. iPad (A16) (/ipad/ipad-a16)
  "ipad-a16": {
    finishShowcase: {
      eyebrow: "FOUR BOLD FINISHES",
      title: "Everyday iPad in vibrant aluminum.",
      tone: "light",
      buyPathOverride: "/shop/buy-ipad/ipad-a16",
      buyLabelPrefix: "Buy iPad in",
      finishes: [
        { name: "Blue", swatchHex: "#628dc4", image: "/products/colors/ipad-standard/blue-a16.jpg", alt: "iPad A16 in Blue" },
        {
          name: "Pink",
          swatchHex: "#e67c9a",
          image: "/products/colors/ipad-standard/pink-a16.jpg",
          alt: "iPad A16 in Pink",
          gallery: [
            { label: "Front & Back", src: "/products/colors/ipad-standard/pink-a16.jpg", alt: "iPad A16 in Pink" },
            { label: "Side Profile", src: "/products/colors/ipad-standard/pink-side.jpg", alt: "iPad A16 Pink slim edge profile" },
          ],
        },
        { name: "Yellow", swatchHex: "#f0d365", image: "/products/colors/ipad-standard/yellow-a16.jpg", alt: "iPad A16 in Yellow" },
        { name: "Silver", swatchHex: "#dce0e4", image: "/products/colors/ipad-standard/silver-a16.jpg", alt: "iPad A16 in Silver" },
      ],
    },
    featureTabs: {
      eyebrow: "EVERYDAY CREATIVITY & STUDY",
      title: "A16 speed, all-screen Liquid Retina, and smart accessories.",
      tone: "light",
      tabs: [
        {
          id: "ipada16-display",
          label: "Liquid Retina",
          eyebrow: "ALL-SCREEN DESIGN",
          title: "Bright 11-inch Liquid Retina display for lectures and streaming.",
          copy: "Write notes, split-screen PDFs and browsers, and enjoy crisp video with True Tone comfort from morning lectures to evening downtime.",
          metric: { value: "A16 Chip", label: "Fast Everyday Multitasking" },
          pills: ["True Tone Display", "12MP Landscape Camera", "Touch ID Top Button"],
          image: { src: "/products/colors/ipad-standard/blue-a16.jpg", alt: "iPad with A16 Liquid Retina display" },
        },
        {
          id: "ipada16-pencil",
          label: "Apple Pencil",
          eyebrow: "DRAW & ANNOTATE",
          title: "Sketch, mark up PDFs, and take crisp handwritten notes.",
          copy: "Pair with Apple Pencil (USB-C) for pixel-precise drawing, tilt sensitivity, and effortless classroom note-taking.",
          pills: ["Apple Pencil (USB-C)", "Tilt Sensitivity", "Low Latency"],
          image: { src: "/products/ipad-redesign/essentials-apple-pencil.webp", alt: "Apple Pencil with iPad" },
        },
        {
          id: "ipada16-folio",
          label: "Magic Keyboard Folio",
          eyebrow: "TWO-PIECE VERSATILITY",
          title: "Full-size typing with a detachable kickstand back.",
          copy: "Snap on Magic Keyboard Folio for comfortable essays, spreadsheets, and a 14-key function row, then detach anytime to read.",
          pills: ["Two-Piece Design", "Click-Anywhere Trackpad", "14-Key Function Row"],
          image: { src: "/products/colors/accessories/magic-keyboard-ipad-white-side.jpg", alt: "White Magic Keyboard Folio side profile for iPad" },
        },
      ],
    },
  },

  // 19. iPad mini (/ipad/ipad-mini-a17-pro)
  "ipad-mini-a17-pro": {
    finishShowcase: {
      eyebrow: "ULTRA-PORTABLE FINISHES",
      title: "Four refined finishes in an 8.3-inch frame.",
      tone: "light",
      buyPathOverride: "/shop/buy-ipad/ipad-mini-a17-pro",
      buyLabelPrefix: "Buy iPad mini in",
      finishes: [
        { name: "Blue", swatchHex: "#a6bfd4", image: "/products/colors/ipad-mini-a17/blue-studio.jpg", alt: "iPad mini in Blue" },
        { name: "Purple", swatchHex: "#c6bdd8", image: "/products/colors/ipad-mini-a17/purple-studio.jpg", alt: "iPad mini in Purple" },
        {
          name: "Starlight",
          swatchHex: "#e7dfd3",
          image: "/products/colors/ipad-mini-a17/starlight-studio.jpg",
          alt: "iPad mini in Starlight",
          gallery: [
            { label: "Studio Front", src: "/products/colors/ipad-mini-a17/starlight-studio.jpg", alt: "iPad mini Starlight front" },
            { label: "Rear Aluminum", src: "/products/colors/ipad-mini-a17/starlight-rear.jpg", alt: "iPad mini Starlight rear" },
          ],
        },
        { name: "Space Gray", swatchHex: "#6c7075", image: "/products/colors/ipad-mini-a17/space-gray-studio.jpg", alt: "iPad mini in Space Gray" },
      ],
    },
    featureTabs: {
      eyebrow: "BUILT FOR ONE-HANDED POWER",
      title: "A17 Pro performance in an ultra-portable 8.3-inch canvas.",
      tone: "light",
      tabs: [
        {
          id: "mini-a17",
          label: "A17 Pro Chip",
          eyebrow: "POCKETABLE POWERHOUSE",
          title: "Pro graphics, Apple Intelligence, and ultra-fast USB-C.",
          copy: "A17 Pro brings hardware-accelerated ray tracing, smooth photo editing, and on-device Apple Intelligence in a form factor that fits in one hand.",
          metric: { value: "8.3\"", label: "Liquid Retina Display" },
          pills: ["A17 Pro Silicon", "Apple Intelligence", "10Gb/s USB-C"],
          image: { src: "/products/colors/ipad-mini-a17/blue-studio.jpg", alt: "iPad mini with A17 Pro chip" },
        },
        {
          id: "mini-pencil",
          label: "Apple Pencil Pro",
          eyebrow: "NOTEBOOK REIMAGINED",
          title: "The ultimate pocket sketchbook and field notebook.",
          copy: "Attach Apple Pencil Pro magnetically to the edge of iPad mini for squeeze palettes, barrel roll precision, and instant Quick Notes anywhere.",
          pills: ["Apple Pencil Pro", "Magnetic Charging", "Hover Preview"],
          image: { src: "/products/ipad-redesign/essentials-apple-pencil.webp", alt: "Apple Pencil Pro with iPad mini" },
        },
        {
          id: "mini-connectivity",
          label: "Go Anywhere",
          eyebrow: "WI-FI 6E & ALL-DAY BATTERY",
          title: "Light enough to carry everywhere across Accra.",
          copy: "At under 300 grams with all-day battery life and Center Stage front camera, iPad mini travels effortlessly from site visits to flights.",
          pills: ["293g Featherlight", "Wi-Fi 6E", "12MP Center Stage"],
          image: { src: "/products/colors/ipad-mini-a17/starlight-rear.jpg", alt: "iPad mini Starlight rear and ultra-thin side profile", fit: "cover" },
        },
      ],
    },
  },

  // 20. Apple Watch Ultra 4 (/watch/apple-watch-ultra-4)
  "apple-watch-ultra-4": {
    finishShowcase: {
      eyebrow: "49MM GRADE 5 TITANIUM",
      title: "Natural Titanium and Black Titanium.",
      subtitle: "Built with a raised titanium bezel and flat sapphire crystal for extreme durability.",
      tone: "ink",
      buyPathOverride: "/shop/buy-watch/apple-watch-ultra-4",
      buyLabelPrefix: "Buy Watch Ultra 4 in",
      finishes: [
        {
          name: "Natural Titanium",
          swatchHex: "#c4beb2",
          description: "Signature brushed grade 5 aerospace titanium paired with International Orange Action button.",
          image: "/products/colors/watch-ultra/natural-titanium-ultra4-hero.jpg",
          alt: "Apple Watch Ultra 4 in Natural Titanium",
          gallery: [
            { label: "Hero View", src: "/products/colors/watch-ultra/natural-titanium-ultra4-hero.jpg", alt: "Watch Ultra 4 Natural Titanium hero" },
            { label: "Studio View", src: "/products/colors/watch-ultra/natural-titanium-ultra4-studio.jpg", alt: "Watch Ultra 4 Natural Titanium studio" },
          ],
        },
        {
          name: "Black Titanium",
          swatchHex: "#202124",
          description: "Satin diamond-like carbon PVD Black Titanium engineered for ultimate scratch resistance.",
          image: "/products/colors/watch-ultra/black-titanium-ultra4-hero.jpg",
          alt: "Apple Watch Ultra 4 in Black Titanium",
          gallery: [
            { label: "Hero View", src: "/products/colors/watch-ultra/black-titanium-ultra4-hero.jpg", alt: "Watch Ultra 4 Black Titanium hero" },
            { label: "Studio View", src: "/products/colors/watch-ultra/black-titanium-ultra4-studio.jpg", alt: "Watch Ultra 4 Black Titanium studio" },
          ],
        },
      ],
    },
    featureTabs: {
      eyebrow: "EXTREME ENGINEERING",
      title: "49mm Grade 5 Titanium built for ocean, trail, and multi-day endurance.",
      tone: "ink",
      tabs: [
        {
          id: "uw4-titanium",
          label: "Titanium & Sapphire",
          eyebrow: "49MM ARMOR",
          title: "Raised titanium bezel protecting flat sapphire crystal.",
          copy: "Corrosion-resistant 49mm titanium withstands coastal salt air, trail impact, and 100-meter dive depths.",
          metric: { value: "3000 nits", label: "Peak Sapphire Display" },
          pills: ["49mm Titanium", "100m Water Resistant", "Night Mode"],
          image: { src: "/products/colors/watch-ultra/natural-titanium-ultra4-hero.jpg", alt: "Apple Watch Ultra 4 Natural Titanium case and bezel detail", fit: "cover" },
        },
        {
          id: "uw4-action",
          label: "Action Button & Siren",
          eyebrow: "TACTILE CONTROL",
          title: "Instant workout start, waypoints, and 86dB safety siren.",
          copy: "Precision dual-frequency L1 + L5 GPS tracks routes accurately across dense cities and rugged terrain.",
          metric: { value: "Up to 72 hrs", label: "Low Power Endurance" },
          pills: ["International Orange Action", "Dual-Frequency GPS", "86dB Siren"],
          image: { src: "/products/campaigns/watch-ultra-4-rugged.webp", alt: "Apple Watch Ultra 4 rugged outdoor capability" },
        },
        {
          id: "uw4-bands",
          label: "Expedition Bands",
          eyebrow: "ALPINE · TRAIL · OCEAN",
          title: "Purpose-built straps engineered for water and endurance.",
          copy: "Swap rapidly between titanium G-hook Alpine Loops, molded Ocean Bands, and lightweight Trail Loops.",
          pills: ["Alpine Loop", "Ocean Band", "Trail Loop"],
          image: { src: "/products/colors/watch-bands/ocean-band-black.jpg", alt: "Apple Watch Ultra molded black Ocean Band" },
        },
      ],
    },
  },

  // 21. Apple Watch SE 3 (/watch/apple-watch-se-3)
  "apple-watch-se-3": {
    finishShowcase: {
      eyebrow: "LIGHTWEIGHT ALUMINUM",
      title: "Midnight and Starlight — ready for every day.",
      tone: "light",
      buyPathOverride: "/shop/buy-watch/apple-watch-se-3",
      buyLabelPrefix: "Buy Watch SE 3 in",
      finishes: [
        {
          name: "Midnight",
          swatchHex: "#1f242d",
          image: "/products/colors/watch-se/midnight-se3-hero.jpg",
          alt: "Apple Watch SE 3 in Midnight",
          gallery: [
            { label: "Hero View", src: "/products/colors/watch-se/midnight-se3-hero.jpg", alt: "Watch SE 3 Midnight hero" },
            { label: "Studio View", src: "/products/colors/watch-se/midnight-se3-studio.jpg", alt: "Watch SE 3 Midnight studio" },
          ],
        },
        {
          name: "Starlight",
          swatchHex: "#e6dfd3",
          image: "/products/colors/watch-se/starlight-se3-hero.jpg",
          alt: "Apple Watch SE 3 in Starlight",
          gallery: [
            { label: "Hero View", src: "/products/colors/watch-se/starlight-se3-hero.jpg", alt: "Watch SE 3 Starlight hero" },
            { label: "Studio View", src: "/products/colors/watch-se/starlight-se3-studio.jpg", alt: "Watch SE 3 Starlight studio" },
          ],
        },
      ],
    },
    featureTabs: {
      eyebrow: "ESSENTIAL PERFORMANCE",
      title: "Fitness motivation, safety alerts, and effortless style.",
      tone: "light",
      tabs: [
        {
          id: "wse3-fitness",
          label: "Workouts & Swimproof",
          eyebrow: "50M WATER RESISTANT",
          title: "Close your Activity Rings and track every session.",
          copy: "Log runs, gym sessions, sleep stages, and lap swims up to 50 meters deep in a featherlight aluminum case.",
          metric: { value: "50m", label: "Swimproof Design" },
          pills: ["Activity Rings", "Heart Rate Alerts", "Sleep Stages"],
          image: { src: "/products/colors/watch-se/starlight-se3-hero.jpg", alt: "Apple Watch SE 3 Starlight workout metrics triptych", fit: "cover" },
        },
        {
          id: "wse3-safety",
          label: "Connected & Safe",
          eyebrow: "PEACE OF MIND",
          title: "Crash Detection, Fall Detection, and Emergency SOS.",
          copy: "Stay reachable with calls and messages on your wrist and set up Apple Watch For Your Kids seamlessly.",
          pills: ["Crash Detection", "Fall Detection", "Family Setup"],
          image: { src: "/products/colors/watch-se/midnight-se3-hero.jpg", alt: "Apple Watch SE 3 Midnight connected view", fit: "cover" },
        },
        {
          id: "wse3-bands",
          label: "Everyday Straps",
          eyebrow: "PERSONAL STYLE",
          title: "Switch looks in seconds with standard Apple Watch bands.",
          copy: "Pair Midnight or Starlight aluminum with breathable Sport Loops, Solo Loops, or classic dress straps.",
          pills: ["Sport Loop", "Solo Loop", "Interchangeable Lugs"],
          image: { src: "/products/colors/watch-bands/sport-loop-starlight.jpg", alt: "Breathable Starlight Sport Loop band for Apple Watch SE 3" },
        },
      ],
    },
  },

  // 22. AirPods 5 (/airpods/airpods-5)
  "airpods-5": {
    finishShowcase: {
      eyebrow: "PRODUCT GALLERY",
      title: "Sculpted open-ear comfort from every perspective.",
      subtitle: "Swipe or pick thumbnails to inspect the contoured earbuds, acoustic vents, and compact USB-C case.",
      tone: "light",
      buyPathOverride: "/shop/buy-airpods/airpods-5",
      buyLabelPrefix: "Buy AirPods 5 in",
      finishes: [
        {
          name: "White",
          swatchHex: "#f5f5f7",
          description: "Refined open-ear acoustic geometry paired with Apple's smallest wireless USB-C charging case.",
          image: "/products/campaigns/airpods-5-product.webp",
          alt: "AirPods 5 earbuds in open charging case",
          gallery: [
            { label: "Open Case", src: "/products/campaigns/airpods-5-product.webp", alt: "AirPods 5 earbuds resting in open case" },
            { label: "Acoustic Detail", src: "/products/campaigns/airpods-5-earbuds.webp", alt: "AirPods 5 dual acoustic vents" },
            { label: "Compact Case", src: "/products/campaigns/airpods-5-front.webp", alt: "AirPods 5 front charging case" },
          ],
          buyQueryColor: "White",
        },
      ],
    },
    featureTabs: {
      eyebrow: "OPEN-EAR COMPUTATIONAL AUDIO",
      title: "Iconic open comfort — now with H2 intelligence.",
      tone: "light",
      tabs: [
        {
          id: "ap5-anc",
          label: "Open-Ear ANC",
          eyebrow: "ADAPTIVE FOCUS",
          title: "Reduce city rumble without silicone ear tips.",
          copy: "Computational audio powered by the H2 chip softens street traffic and cabin hum while keeping calls clear with Voice Isolation.",
          metric: { value: "Apple H2", label: "Computational Audio" },
          pills: ["Adaptive Audio", "Transparency Mode", "Conversation Awareness"],
          image: { src: "/products/campaigns/airpods-5-earbuds.webp", alt: "AirPods 5 acoustic design" },
        },
        {
          id: "ap5-case",
          label: "Compact USB-C Case",
          eyebrow: "30 HOURS TOTAL",
          title: "10% smaller case with Find My speaker & wireless charge.",
          copy: "Slip into any pocket and charge via USB-C, Apple Watch charger, or Qi wireless pads.",
          metric: { value: "30 Hours", label: "Total Playback With Case" },
          pills: ["USB-C Fast Charge", "Qi Wireless", "Find My Speaker"],
          image: { src: "/products/campaigns/airpods-5-front.webp", alt: "AirPods 5 charging case" },
        },
        {
          id: "ap5-spatial",
          label: "Spatial Audio",
          eyebrow: "3D SOUNDSTAGE",
          title: "Personalized Spatial Audio with head tracking.",
          copy: "Experience Dolby Atmos playlists, movies, and FaceTime calls with lifelike directional presence.",
          pills: ["Dynamic Head Tracking", "Custom Driver", "Seamless Apple Switching"],
          image: { src: "/products/campaigns/airpods-5-lifestyle.webp", alt: "AirPods 5 spatial listening" },
        },
      ],
    },
  },

  // 23. AirPods Max 2 (/airpods/airpods-max-2)
  "airpods-max-2": {
    finishShowcase: {
      eyebrow: "FIVE ANODIZED ALUMINUM FINISHES",
      title: "Studio symmetry in five vibrant colors.",
      subtitle: "Preview front and studio profile views across every AirPods Max USB-C finish.",
      tone: "light",
      buyPathOverride: "/shop/buy-airpods/airpods-max-usb-c",
      buyLabelPrefix: "Buy AirPods Max in",
      finishes: [
        {
          name: "Midnight",
          swatchHex: "#202530",
          image: "/products/colors/airpods-max/midnight-hero.jpg",
          alt: "AirPods Max in Midnight",
          gallery: [
            { label: "Front & Side", src: "/products/colors/airpods-max/midnight-hero.jpg", alt: "AirPods Max Midnight" },
            { label: "Studio View", src: "/products/colors/airpods-max/midnight-studio.png", alt: "AirPods Max Midnight studio" },
          ],
        },
        {
          name: "Starlight",
          swatchHex: "#e6dfd3",
          image: "/products/colors/airpods-max/starlight-hero.jpg",
          alt: "AirPods Max in Starlight",
          gallery: [
            { label: "Front & Side", src: "/products/colors/airpods-max/starlight-hero.jpg", alt: "AirPods Max Starlight" },
            { label: "Studio View", src: "/products/colors/airpods-max/starlight-studio.png", alt: "AirPods Max Starlight studio" },
          ],
        },
        {
          name: "Blue",
          swatchHex: "#6f8fb0",
          image: "/products/colors/airpods-max/blue-hero.jpg",
          alt: "AirPods Max in Blue",
          gallery: [
            { label: "Front & Side", src: "/products/colors/airpods-max/blue-hero.jpg", alt: "AirPods Max Blue" },
            { label: "Studio View", src: "/products/colors/airpods-max/blue-studio.png", alt: "AirPods Max Blue studio" },
          ],
        },
        {
          name: "Purple",
          swatchHex: "#b7acc9",
          image: "/products/colors/airpods-max/purple-hero.jpg",
          alt: "AirPods Max in Purple",
          gallery: [
            { label: "Front & Side", src: "/products/colors/airpods-max/purple-hero.jpg", alt: "AirPods Max Purple" },
            { label: "Studio View", src: "/products/colors/airpods-max/purple-studio.png", alt: "AirPods Max Purple studio" },
          ],
        },
        {
          name: "Orange",
          swatchHex: "#e89268",
          image: "/products/colors/airpods-max/orange-hero.jpg",
          alt: "AirPods Max in Orange",
          gallery: [
            { label: "Front & Side", src: "/products/colors/airpods-max/orange-hero.jpg", alt: "AirPods Max Orange" },
            { label: "Studio View", src: "/products/colors/airpods-max/orange-studio.png", alt: "AirPods Max Orange studio" },
          ],
        },
      ],
    },
    featureTabs: {
      eyebrow: "OVER-EAR ACOUSTIC ENGINEERING",
      title: "High-fidelity studio sound built into anodized aluminum.",
      subtitle: "Explore the acoustic design, Pro-level Active Noise Cancellation, and USB-C lossless connectivity of AirPods Max.",
      tone: "ink",
      tabs: [
        {
          id: "apmax-driver",
          label: "High-Fidelity Sound",
          eyebrow: "CUSTOM 40MM DRIVER",
          title: "Rich, deep bass and ultra-low distortion across the audible range.",
          copy: "The Apple-designed dynamic driver paired with dual-neodymium ring magnets delivers crisp studio detail from subtle vocals to cinema soundtracks.",
          metric: { value: "20 Hours", label: "Listening With ANC & Spatial Audio" },
          pills: ["Custom 40mm Driver", "Adaptive EQ", "Personalized Spatial Audio"],
          image: { src: "/products/colors/airpods-max/midnight-hero.jpg", alt: "AirPods Max anodized aluminum ear cups" },
        },
        {
          id: "apmax-anc",
          label: "Pro-Level ANC",
          eyebrow: "IMMERSION & TRANSPARENCY",
          title: "Shut out cabin and city noise — or switch to Transparency instantly.",
          copy: "Acoustic memory-foam ear cushions create a gentle seal while six outward-facing microphones cancel ambient noise in real time.",
          pills: ["Pro-Level ANC", "Transparency Button", "Memory-Foam Cushions"],
          image: { src: "/products/colors/airpods-max/starlight-hero.jpg", alt: "AirPods Max acoustic cushions and Digital Crown" },
        },
        {
          id: "apmax-usbc",
          label: "USB-C & Comfort",
          eyebrow: "KNIT MESH CANOPY",
          title: "One USB-C cable for charging and effortless all-day comfort.",
          copy: "A breathable knit mesh canopy distributes weight evenly while USB-C charging works with the same cable as your iPhone, iPad, and Mac.",
          pills: ["USB-C Charging", "Digital Crown Control", "Smart Case Included"],
          image: { src: "/products/colors/airpods-max/blue-hero.jpg", alt: "AirPods Max USB-C in Blue" },
        },
      ],
    },
  },
};

export function getLearnMoreInteractiveExperience(slug?: string): LearnMoreInteractiveExperience | undefined {
  if (!slug) return undefined;
  const key = slug.trim().toLowerCase();
  const base = learnMoreInteractiveExperiences[key];

  // Attach shared family comparison & curated shopping shelves cleanly with model-accurate headings
  if (key === "iphone-18-pro" || key === "iphone-18-pro-max") {
    return {
      ...learnMoreInteractiveExperiences["iphone-18-pro"],
      comparison: learnMoreInteractiveExperiences.iphone.comparison,
      curatedShowcase: learnMoreInteractiveExperiences.iphone.curatedShowcase,
    };
  }
  if (key === "iphone-air" || key === "iphone-17" || key === "iphone-16" || key === "iphone-16e") {
    return {
      ...base,
      featureTabs: base?.featureTabs || learnMoreInteractiveExperiences.iphone.featureTabs,
      comparison: learnMoreInteractiveExperiences.iphone.comparison,
      curatedShowcase: learnMoreInteractiveExperiences.iphone.curatedShowcase,
    };
  }
  if (key === "macbook-pro" || key === "mac-mini") {
    const macShelf = learnMoreInteractiveExperiences["macbook-air"].curatedShowcase;
    return {
      ...base,
      comparison:
        key === "mac-mini" ? undefined : learnMoreInteractiveExperiences["macbook-air"].comparison,
      curatedShowcase: macShelf
        ? {
            ...macShelf,
            eyebrow: key === "mac-mini" ? "MAC MINI ESSENTIALS" : "MACBOOK PRO ESSENTIALS",
            title: key === "mac-mini" ? "Complete your Mac mini workstation." : "Pair MacBook Pro with pro accessories.",
          }
        : undefined,
    };
  }
  if (key === "ipad-pro" || key === "ipad-a16" || key === "ipad-mini-a17-pro") {
    const ipadShelf = learnMoreInteractiveExperiences["ipad-air"].curatedShowcase;
    const labelMap: Record<string, { eyebrow: string; title: string }> = {
      "ipad-pro": { eyebrow: "IPAD PRO ESSENTIALS", title: "Pair iPad Pro with genuine Apple accessories." },
      "ipad-a16": { eyebrow: "IPAD ESSENTIALS", title: "Complete your iPad setup with authentic accessories." },
      "ipad-mini-a17-pro": { eyebrow: "IPAD MINI ESSENTIALS", title: "Pair iPad mini with Apple Pencil Pro and fast charging." },
    };
    return {
      ...base,
      featureTabs: base?.featureTabs || learnMoreInteractiveExperiences["ipad-air"].featureTabs,
      comparison: learnMoreInteractiveExperiences["ipad-air"].comparison,
      curatedShowcase: ipadShelf ? { ...ipadShelf, ...labelMap[key] } : undefined,
    };
  }
  if (key === "apple-watch-ultra-4" || key === "apple-watch-se-3") {
    const watchShelf = learnMoreInteractiveExperiences["apple-watch-series-12"].curatedShowcase;
    return {
      ...base,
      featureTabs: base?.featureTabs || learnMoreInteractiveExperiences["apple-watch-series-12"].featureTabs,
      comparison: learnMoreInteractiveExperiences["apple-watch-series-12"].comparison,
      curatedShowcase: watchShelf
        ? {
            ...watchShelf,
            eyebrow: key === "apple-watch-ultra-4" ? "WATCH ULTRA ESSENTIALS" : "APPLE WATCH ESSENTIALS",
          }
        : undefined,
    };
  }
  if (key === "airpods-5" || key === "airpods-max-2") {
    const audioShelf = learnMoreInteractiveExperiences["airpods-pro-3"].curatedShowcase;
    return {
      ...base,
      featureTabs: base?.featureTabs || learnMoreInteractiveExperiences["airpods-pro-3"].featureTabs,
      comparison: learnMoreInteractiveExperiences["airpods-pro-3"].comparison,
      curatedShowcase: audioShelf
        ? {
            ...audioShelf,
            eyebrow: key === "airpods-max-2" ? "AIRPODS MAX ESSENTIALS" : "AIRPODS ESSENTIALS",
            title: key === "airpods-max-2" ? "Pair AirPods Max with fast USB-C power and Apple devices." : "Complete your AirPods setup.",
          }
        : undefined,
    };
  }
  return base;
}
