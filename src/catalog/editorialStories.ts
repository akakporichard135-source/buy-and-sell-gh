import macMiniHero from "../assets/homepage/homepage-mac-mini-white.webp";
import macMiniDetail from "../assets/homepage/homepage-mac-mini-m6-launch.webp";
import airpodsPro3Catalogue from "../assets/catalogue-products/airpods-pro-3-premium.webp";
import ipadAirBlueWhite from "../assets/catalogue-products/ipad-air-11-inch-m3-premium.webp";
import ipadPro11M4Catalogue from "../assets/catalogue-products/ipad-pro-11-inch-m4-premium.webp";
import ipadKeyboardWhite from "../assets/catalogue-products/apple-magic-keyboard-ipad-premium.webp";
import macbookAir13M4Catalogue from "../assets/catalogue-products/macbook-air-13-inch-m4-premium.webp";
import macbookPro14M4Catalogue from "../assets/catalogue-products/macbook-pro-14-inch-m4-premium.webp";
import { extendedEditorialStories } from "./extendedEditorialStories";
import type { LearnMoreInteractiveExperience } from "./learnMoreModules";
import type { ImagePresentationConfig } from "../cms/types";

export type EditorialTone = "light" | "ink" | "blue" | "plum" | "sage";

export type LearnMoreBlockKey =
  | "highlights"
  | "finish-showcase"
  | "cinematic-video"
  | "feature-tabs"
  | "chapters"
  | "comparison"
  | "information"
  | "curated-shelf"
  | "assurance"
  | "final-banner";

export const DEFAULT_LEARN_MORE_BLOCK_ORDER: LearnMoreBlockKey[] = [
  "highlights",
  "finish-showcase",
  "cinematic-video",
  "feature-tabs",
  "chapters",
  "comparison",
  "information",
  "curated-shelf",
  "assurance",
  "final-banner",
];

export type EditorialImage = {
  src: string;
  mobileSrc?: string;
  videoSrc?: string;
  mobileVideoSrc?: string;
  posterSrc?: string;
  mediaMode?: "image" | "video";
  autoplay?: boolean;
  muted?: boolean;
  loop?: boolean;
  controls?: boolean;
  layout?: "contained" | "full-width";
  alt: string;
  fit?: "contain" | "cover";
  position?: string;
  cmsAssetOverride?: boolean;
  imagePresentation?: ImagePresentationConfig;
};

export type EditorialInfoItem = {
  category: string;
  heading: string;
  description: string;
};

export type EditorialInformation = {
  enabled?: boolean;
  eyebrow?: string;
  title: string;
  intro: string;
  items: EditorialInfoItem[];
};

export type EditorialAssuranceItem = {
  title: string;
  description: string;
};

export type EditorialAssuranceConfig = {
  enabled?: boolean;
  eyebrow?: string;
  title?: string;
  items?: EditorialAssuranceItem[];
};

export type EditorialHighlightsHeader = {
  enabled?: boolean;
  eyebrow?: string;
  title?: string;
};

export type EditorialFinalBannerConfig = {
  enabled?: boolean;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
};

export type EditorialCinematicVideo = {
  src: string;
  mobileSrc?: string;
  poster: string;
  alt: string;
  eyebrow?: string;
  headline?: string;
  subheadline?: string;
  aspectRatio?: string;
  isClean?: boolean;
  fit?: "contain" | "cover";
  loopStart?: number;
  loopEnd?: number;
  playbackRate?: number;
  mobileLoopStart?: number;
  mobileLoopEnd?: number;
  mobilePlaybackRate?: number;
};

export type EditorialStory = {
  slug: string;
  name: string;
  eyebrow: string;
  tagline: string;
  introText?: string;
  buyPath: string;
  buyLabel?: string;
  secondaryLabel?: string;
  secondaryPath?: string;
  customRoute?: string;
  backgroundColor?: string;
  backgroundGradient?: string;
  hero: EditorialImage;
  heroTone: EditorialTone;
  highlightsHeader?: EditorialHighlightsHeader;
  highlights: Array<{ label: string; title: string; image: EditorialImage; tone: EditorialTone; enabled?: boolean }>;
  cinematicVideo?: EditorialCinematicVideo;
  chapters: Array<{
    id: string;
    label: string;
    title: string;
    copy?: string;
    image?: EditorialImage;
    tone: EditorialTone;
    layout: "stage" | "split";
    metric?: { value: string; label: string };
    pills?: string[];
    enabled?: boolean;
  }>;
  finalImage?: EditorialImage;
  finalBanner?: EditorialFinalBannerConfig;
  information: EditorialInformation;
  assurance?: EditorialAssuranceConfig;
  /** Admin-managed interactive modules (Finish Studio, Feature Tabs, Comparison Matrix, Curated Shelf) */
  interactive?: LearnMoreInteractiveExperience;
  /** Explicit block ordering & visibility for the public Learn More page and Admin outline */
  blockOrder?: LearnMoreBlockKey[];
  hiddenBlocks?: Partial<Record<LearnMoreBlockKey, boolean>>;
  /** Set when highlights/chapters/interactive/information have been explicitly edited in Admin CMS */
  cmsHighlightsManaged?: boolean;
  cmsChaptersManaged?: boolean;
  cmsInteractiveManaged?: boolean;
  cmsInformationManaged?: boolean;
};

const campaign = "/products/campaigns";
const ipadAirWhite = `${campaign}/ipad-air-editorial-pure-white.png`;
const homepage = "/products/homepage";
const suppliedIphone = "/products/story";
const airpodsPro3Apple = "/products/story/airpods-pro-3-apple.jpg";
const airpodsPro3AncDark = "/products/story/airpods-pro-3-anc-dark.jpg";
const airpodsPro3CaseStudio = "/products/story/airpods-pro-3-case-studio.jpg";

export const editorialStories: Record<string, EditorialStory> = {
  "iphone-18-pro": {
    slug: "iphone-18-pro",
    name: "iPhone 18 Pro",
    eyebrow: "A new perspective on Pro",
    tagline: "Pro further.",
    buyPath: "/shop/buy-iphone/iphone-18-pro",
    hero: { src: `${suppliedIphone}/iphone-18-pro-supplied-burgundy-front-back.jpg`, alt: "Burgundy iPhone 18 Pro shown from the front and back" },
    heroTone: "ink",
    highlights: [
      { label: "Camera", title: "Pro optical plateau.", image: { src: "/products/colors/iphone-18-pro/deep-burgundy-camera.jpg", alt: "Close crop of the Deep Burgundy iPhone 18 Pro rear camera plateau", fit: "cover" }, tone: "light" },
      { label: "Silicon", title: "A19 Pro architecture.", image: { src: `${campaign}/iphone-18-pro-chip-a19.jpg`, alt: "A19 Pro 3nm silicon die visual with gold and blue microcircuit paths on black", fit: "cover" }, tone: "ink" },
      { label: "Craftsmanship", title: "Contoured titanium rail.", image: { src: `${suppliedIphone}/iphone-18-pro-supplied-burgundy-side.jpg`, alt: "Burgundy iPhone side profile showing its frame and controls" }, tone: "ink" },
      { label: "Display", title: "Super Retina XDR canvas.", image: { src: `${suppliedIphone}/iphone-18-pro-supplied-silver-front.jpg`, alt: "Straight-on view of a silver iPhone display and its narrow border" }, tone: "light" },
      { label: "Finishes", title: "Four titanium expressions.", image: { src: `${suppliedIphone}/iphone-18-pro-supplied-four-finishes.jpg`, alt: "Rear views of black, silver, blue and burgundy iPhone finishes", fit: "cover" }, tone: "ink" },
    ],
    cinematicVideo: {
      src: "/videos/learn-more/iphone-18-pro-cinematic-20261011.mp4",
      mobileSrc: "/videos/learn-more/iphone-18-pro-cinematic-20261011.mp4",
      poster: "/products/story/iphone-18-pro-cinematic-poster-20261011.webp",
      alt: "iPhone 18 Pro in aerospace titanium cinematic presentation",
      eyebrow: "Cinematic Hardware",
      headline: "Precision in continuous motion.",
      subheadline: "Grade 5 titanium sculpted to catch every highlight, contoured for effortless grip.",
      aspectRatio: "16/9",
      isClean: true,
      fit: "contain",
      loopStart: 0.08,
      loopEnd: 4,
      playbackRate: 0.72,
      mobileLoopStart: 0.08,
      mobileLoopEnd: 4,
      mobilePlaybackRate: 1,
    },
    chapters: [
      {
        id: "craftsmanship",
        label: "Craftsmanship",
        title: "Forged in aerospace-grade titanium.",
        copy: "The contoured grade 5 titanium enclosure gives iPhone 18 Pro an unmistakable presence in hand. Softened edges, refined satin finishes, and precision-engineered glass meet to create our lightest, strongest, and most ergonomically balanced Pro device ever crafted.",
        image: { src: `${suppliedIphone}/iphone-18-pro-supplied-burgundy-side.jpg`, alt: "Burgundy iPhone 18 Pro side profile with visible frame and buttons" },
        tone: "ink",
        layout: "split",
        metric: { value: "Grade 5", label: "Aerospace Titanium" },
        pills: ["Contoured Edges", "Textured Matte Glass", "Ceramic Shield"],
      },
      {
        id: "display",
        label: "Super Retina XDR",
        title: "Borders pushed to the absolute edge.",
        copy: "An expansive all-screen OLED canvas featuring ProMotion technology with adaptive refresh rates up to 120Hz. With peak outdoor brightness of 2500 nits and ultra-thin borders, every HDR video, photograph, and graphic renders with extraordinary clarity and depth.",
        image: { src: `${suppliedIphone}/iphone-18-pro-supplied-silver-front.jpg`, alt: "Full front view of the silver iPhone display and bezel" },
        tone: "light",
        layout: "stage",
        metric: { value: "2500 nits", label: "Peak Outdoor Brightness" },
        pills: ["ProMotion 120Hz", "Always-On Display", "Ultra-thin Borders"],
      },
      {
        id: "camera",
        label: "Pro Optical Architecture",
        title: "A studio in your pocket. From macro to telephoto.",
        copy: "A knurled titanium plateau houses three breakthrough sensors: a 48MP Fusion primary sensor with 2nd-gen Sensor-shift OIS, a high-resolution Ultra Wide, and a dedicated 5x Telephoto periscope lens. Capture cinema-grade ProRes log video and authentic skin tones in any lighting.",
        image: { src: "/products/learn-more-editorial/iphone/camera-macro.jpg", alt: "Macro close-up of dark brushed titanium triple-lens optical camera array on black", fit: "cover" },
        tone: "ink",
        layout: "split",
        metric: { value: "5x Optical", label: "Periscope Telephoto" },
        pills: ["48MP Fusion Sensor", "ProRes Log Video", "Sensor-shift OIS Gen 2"],
      },
      {
        id: "silicon",
        label: "A19 Pro Silicon",
        title: "Monumental speed. Relentless efficiency.",
        copy: "Built on an advanced 3nm architecture, the A19 Pro chip delivers unprecedented CPU computing power and hardware-accelerated ray tracing. Experience console-quality gaming, instant AI intelligence, and phenomenal power efficiency for true all-day battery life.",
        image: { src: `${campaign}/iphone-18-pro-chip-a19.jpg`, alt: "A19 Pro silicon architecture on deep black background", fit: "cover" },
        tone: "ink",
        layout: "stage",
        metric: { value: "3nm", label: "Advanced Silicon Architecture" },
        pills: ["Hardware Ray Tracing", "6-Core GPU", "16-Core Neural Engine"],
      },
      {
        id: "intelligence",
        label: "Apple Intelligence",
        title: "Personal, private, powerful system intelligence.",
        copy: "Integrated deeply across iOS, Apple Intelligence combines on-device processing and Private Cloud Compute to generate text, synthesize priority notifications, and understand personal context while keeping sensitive personal information strictly protected.",
        image: { src: "/products/colors/iphone-18-pro/light-blue-camera.jpg", alt: "Light Blue iPhone 18 Pro rear camera and titanium detail" },
        tone: "light",
        layout: "split",
        metric: { value: "On-Device", label: "Private Cloud Compute" },
        pills: ["Writing Tools", "Contextual Siri", "End-to-End Privacy"],
      },
      {
        id: "endurance",
        label: "All-Day Battery & USB-C",
        title: "Endurance engineered for your most demanding days.",
        copy: "A high-density battery cell pairs with the power efficiency of A19 Pro silicon to deliver dependable all-day stamina. Charge up to 50 percent in thirty minutes with fast USB-C, or snap effortlessly onto MagSafe wireless chargers at your desk or bedside.",
        image: { src: "/products/iphone-redesign/essentials-charging-clean.png", alt: "Fast USB-C power adapter, braided cable, and MagSafe wireless charger for iPhone 18 Pro" },
        tone: "light",
        layout: "split",
        metric: { value: "All-Day", label: "Battery Stamina" },
        pills: ["Fast USB-C 10Gb/s", "MagSafe Wireless", "Smart Power Management"],
      },
      {
        id: "lifestyle",
        label: "Everyday Ambition",
        title: "Engineered for Ghana's brightest creators.",
        copy: "From sunrise creative sessions in Cantonments to dusk meetings overlooking the Accra skyline, iPhone 18 Pro is built to keep pace with visionary entrepreneurs, artists, and leaders shaping the future of West Africa. Trusted original hardware backed by Buy & Sell GH.",
        image: { src: `${campaign}/iphone-18-pro-lifestyle-accra.jpg`, alt: "Executive holding a titanium flagship smartphone overlooking the golden-hour Accra skyline from a modern concrete-and-timber studio", fit: "cover", position: "center top" },
        tone: "light",
        layout: "split",
        metric: { value: "100%", label: "Verified Authentic Hardware" },
        pills: ["Accra Showroom", "Dome Pillar 2", "Ghana-wide Delivery"],
      },
      {
        id: "titanium-finishes",
        label: "Finishes",
        title: "Four expressions of pure titanium.",
        copy: "Available in Deep Burgundy, Space Black, Natural Titanium, and Light Blue. Each finish utilizes an advanced physical vapor deposition process to bond color directly into the titanium matrix for enduring beauty and scratch resistance.",
        image: { src: `${suppliedIphone}/iphone-18-pro-supplied-four-finishes.jpg`, alt: "Black, silver, blue and burgundy iPhone 18 Pro rear views", fit: "cover" },
        tone: "ink",
        layout: "stage",
        pills: ["Deep Burgundy", "Space Black", "Natural Titanium", "Light Blue"],
      },
    ],
    finalImage: { src: `${suppliedIphone}/iphone-18-pro-supplied-blue-front-back.jpg`, alt: "Blue iPhone 18 Pro shown from the front and back" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Designed for what matters most.",
      intro: "iPhone 18 Pro combines aerospace-grade titanium, our most advanced camera system, and an immersive all-screen experience crafted for peak everyday performance.",
      items: [
        {
          category: "DESIGN",
          heading: "Precision titanium craftsmanship.",
          description: "Aerospace-grade titanium combines exceptional strength with a remarkably lightweight feel. Contoured edges and textured matte glass create a secure, comfortable hold from morning to night.",
        },
        {
          category: "DISPLAY",
          heading: "Immersive Super Retina display.",
          description: "An edge-to-edge display with razor-thin borders offers deep contrast, vivid colors, and exceptional clarity for reading, editing photos, and enjoying HDR content in any lighting.",
        },
        {
          category: "CAMERA",
          heading: "Pro optical versatility.",
          description: "A three-lens system engineered for professional flexibility, giving you ultra-wide expanses, crisp everyday captures, and dedicated telephoto reach with rich depth and authentic color fidelity.",
        },
        {
          category: "PERFORMANCE",
          heading: "Engineered for endurance and speed.",
          description: "Designed to power high-framerate gaming, smooth multitasking, and intensive creative workflows while maximizing energy efficiency for all-day battery confidence.",
        },
      ],
    },
  },
  "iphone-duo": {
    slug: "iphone-duo",
    name: "iPhone Duo",
    eyebrow: "Room to unfold",
    tagline: "A different way to see more.",
    buyPath: "/shop/buy-iphone/iphone-duo",
    buyLabel: "Buy",
    hero: { src: `${campaign}/iphone-duo-open.webp`, alt: "iPhone Duo foldable phone opened wide" },
    heroTone: "light",
    highlights: [
      { label: "The fold", title: "Small moment. Bigger canvas.", image: { src: "/products/learn-more-editorial/iphone-duo/hinge-macro.jpg", alt: "Close studio macro of satin-brushed titanium foldable hinge spine on cool pale blue mist", fit: "cover" }, tone: "blue" },
      { label: "Open", title: "Make space for more.", image: { src: "/products/learn-more-editorial/iphone-duo/multitasking-desk.jpg", alt: "Ultra-thin Space Black foldable smartphone opened flat on a dark architectural walnut studio desk", fit: "cover" }, tone: "ink" },
      { label: "Profile", title: "The form tells the story.", image: { src: "/products/learn-more-editorial/iphone-duo/folded-hand-lifestyle.jpg", alt: "Folded silver-titanium book-style smartphone held comfortably in sunlit Accra lounge", fit: "cover", position: "center top" }, tone: "light" },
      { label: "Together", title: "Two sides of one idea.", image: { src: `${campaign}/iphone-duo-pair.webp`, alt: "Two iPhone Duo devices showing open and closed versatility" }, tone: "ink" },
    ],
    cinematicVideo: {
      src: "/videos/learn-more/iphone-duo-showcase.mp4",
      poster: "/products/homepage/iphone-duo.webp",
      alt: "iPhone Duo dual-screen foldable phone in motion",
      eyebrow: "Dual Canvas",
      headline: "Engineered to unfold seamlessly.",
      subheadline: "A continuous dual-display experience articulated on a precision multi-axis hinge.",
      aspectRatio: "16/9",
      isClean: true,
    },
    chapters: [
      {
        id: "fold",
        label: "The fold",
        title: "Open up the possibilities.",
        copy: "Closed, iPhone Duo travels effortlessly as a compact, pocket-ready phone. Unfold it, and an expansive dual-display canvas opens up new ways to read, multitask, and collaborate side by side with unprecedented flexibility.",
        image: { src: "/products/colors/iphone-duo/pure-white-front.jpg", alt: "iPhone Duo Pure White unfolded showcasing expansive canvas", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "2-in-1", label: "Pocket to Canvas" },
        pills: ["Dual OLED", "Compact Folded Profile", "Ultra-Thin Glass"],
      },
      {
        id: "hinge",
        label: "Precision Hinge",
        title: "Zero-gap multi-axis articulation.",
        copy: "A precision-engineered titanium alloy hinge provides ultra-smooth resistance and multi-angle freestanding stability. Set it upright for handsfree video meetings or snap it shut completely flat with zero visible gap along the fold.",
        image: { src: "/products/learn-more-editorial/iphone-duo/hinge-macro.jpg", alt: "Studio macro of satin-brushed titanium foldable hinge spine on pale ice-blue mist", fit: "cover" },
        tone: "blue",
        layout: "split",
        metric: { value: "180°", label: "Fluid Articulation" },
        pills: ["Titanium Alloy Core", "Zero Gap Seal", "Freestanding Flex Mode"],
      },
      {
        id: "multitasking",
        label: "Multitasking",
        title: "True side-by-side app productivity.",
        copy: "Run two full-screen apps concurrently without compromise. Compare financial sheets while drafting emails, drag and drop images directly into presentations, or monitor market indicators beside active client conversations.",
        image: { src: "/products/learn-more-editorial/iphone-duo/multitasking-desk.jpg", alt: "Space Black foldable smartphone opened flat on dark walnut desk for widescreen productivity", fit: "cover" },
        tone: "ink",
        layout: "split",
        metric: { value: "Dual App", label: "Concurrent Multitasking" },
        pills: ["Drag & Drop", "Split-Screen Canvas", "App Pair Shortcuts"],
      },
      {
        id: "coverscreen",
        label: "Cover Screen",
        title: "Instant single-handed quick actions.",
        copy: "When folded, the outer display delivers a complete single-handed smartphone experience. Reply to urgent messages, navigate Accra traffic with Apple Maps, or authenticate payments with one natural swipe.",
        image: { src: "/products/learn-more-editorial/iphone-duo/folded-hand-lifestyle.jpg", alt: "Folded silver-titanium foldable phone held one-handed in sunlit modern Accra lounge", fit: "cover", position: "center top" },
        tone: "light",
        layout: "split",
        metric: { value: "One-Handed", label: "Cover Screen Reach" },
        pills: ["Quick Actions", "Instant Notifications", "Compact Ergonomics"],
      },
      {
        id: "everyday",
        label: "Everyday Ambition",
        title: "Engineered for high-tempo daily workflows.",
        copy: "The distributed dual-cell battery architecture delivers balanced weight distribution and true all-day stamina. Whether managing logistics across Ghana or streaming widescreen video, iPhone Duo adapts instantly to your workflow.",
        image: { src: `${homepage}/iphone-duo.webp`, alt: "Open foldable phone held comfortably in two hands", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "All-Day", label: "Distributed Battery" },
        pills: ["Dual-Cell Power", "Ghana Showroom", "Dome Pillar 2"],
      },
    ],
    finalImage: { src: `${campaign}/iphone-duo-pair.webp`, alt: "iPhone Duo folded and open pair" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Two ways to experience your day.",
      intro: "iPhone Duo redefines mobile versatility, bridging the convenience of a compact phone with the productivity of an expansive foldable canvas.",
      items: [
        {
          category: "THE CANVAS",
          heading: "Compact when folded. Expansive when open.",
          description: "Slip it into your pocket with ease, then open the dual display to spread out spreadsheets, read side-by-side documents, or immerse yourself in widescreen video.",
        },
        {
          category: "DESIGN",
          heading: "Precision hinge engineering.",
          description: "Crafted with durable materials and smooth resistance, the hinge holds steady at multiple viewing angles for hands-free photography, typing, and video meetings.",
        },
        {
          category: "MULTITASKING",
          heading: "Effortless side-by-side workflows.",
          description: "Drag and drop content between windows, compare notes while browsing, and switch between tasks fluidly on an expansive split-screen workspace.",
        },
        {
          category: "DURABILITY",
          heading: "Built for continuous folding.",
          description: "Engineered with resilient display layers and a reinforced frame designed to maintain a smooth touch response and reliable structural integrity through daily use.",
        },
      ],
    },
  },
  "apple-watch-series-12": {
    slug: "apple-watch-series-12",
    name: "Apple Watch Series 12",
    eyebrow: "A WORK OF HEART",
    tagline: "The most accurate heart rate sensing in a wearable — now with Siri AI.",
    buyPath: "/shop/buy-watch/apple-watch-series-12",
    hero: { src: `${campaign}/watch-series-12-hero.webp`, alt: "Apple Watch Series 12 on clean display", fit: "contain" },
    heroTone: "light",
    highlights: [
      { label: "Precision Craft", title: "Ultra-thin sculpted aluminum & titanium housing with knurled Digital Crown.", image: { src: "/products/learn-more-editorial/watch-s12/crown-case-macro.jpg", alt: "Extreme studio macro of Jet Black anodized smartwatch case edge, flush side button, and knurled Digital Crown on black", fit: "cover" }, tone: "ink" },
      { label: "Morning Readiness", title: "Wake up to one clear Readiness Score plus Sleep Score and HRV insights.", image: { src: `${campaign}/watch-series-12-display.webp`, alt: "Apple Watch Series 12 wide-angle OLED readiness display" }, tone: "light" },
      { label: "Coastal Wellness", title: "Effortless on-wrist tracking from sunrise runs to evening recovery.", image: { src: "/products/learn-more-editorial/watch-s12/wrist-lifestyle.jpg", alt: "Golden-hour Accra coastal wellness runner wearing slim Jet Black smartwatch", fit: "cover" }, tone: "blue" },
      { label: "Heart Health", title: "ECG app, blood oxygen, cycle tracking, and chronic high blood pressure alerts.", image: { src: "/products/colors/watch-s12/radiant-gold-hero.jpg", alt: "Apple Watch Series 12 Radiant Gold Milanese Loop triptych showing heart rate BPM display", fit: "cover" }, tone: "light" },
      { label: "Eight Finishes", title: "Jet Black aluminum, polished titanium, and sleek Pearl White ceramic.", image: { src: "/products/colors/watch-s12/dark-bronze-hero.jpg", alt: "Apple Watch Series 12 Dark Bronze titanium case and macro edge", fit: "cover" }, tone: "light" },
    ],
    chapters: [
      {
        id: "silhouette",
        label: "Ready. Set. Know.",
        title: "Morning Readiness Score and Sleep Score built around you.",
        copy: "Start every day knowing your capacity to train, work, or recover. Series 12 analyzes sleep duration, bedtime consistency, sleep stages, overnight HRV, and daytime vitals to deliver a clear daily Readiness Score right on your wrist.",
        image: { src: "/products/learn-more-editorial/watch-s12/wrist-lifestyle.jpg", alt: "Runner pausing at golden sunrise along the Accra coast wearing slim Jet Black smartwatch", fit: "cover" },
        tone: "light",
        layout: "split",
        metric: { value: "Readiness", label: "Daily Recovery & Sleep Score" },
        pills: ["Sleep Score", "Overnight & Daytime HRV", "Workout Buddy", "Wide-Angle OLED"],
      },
      {
        id: "health",
        label: "Heartcore Innovation",
        title: "Know your body. Insights and out.",
        copy: "Powered by the all-new Health Sensing System, Apple Watch Series 12 brings clinically validated ECG recordings, blood oxygen tracking, Cycle Tracking, sleep apnea alerts, and hypertension notifications together in one thin, comfortable profile.",
        image: { src: "/products/learn-more-editorial/watch-s12/crown-case-macro.jpg", alt: "Studio macro of Jet Black smartwatch anodized case, curved sapphire bezel, and precision-knurled Digital Crown", fit: "cover" },
        tone: "ink",
        layout: "stage",
        metric: { value: "24/7", label: "Precision Health Sensing" },
        pills: ["ECG App", "Blood Oxygen", "Hypertension Alerts", "Sleep Apnea Detection"],
      },
      {
        id: "siri-ai",
        label: "Wearable AI Assistant",
        title: "Say hello to Siri AI — powered by the S11 chip.",
        copy: "With Audio Intelligence on the new S11 chip, Siri Recap turns spoken discussions into crisp titles and key points without storing raw audio recordings, while Live Rewind helps catch what you just missed and Sound Recognition alerts you to important sounds around you.",
        image: { src: "/products/colors/watch-s12/space-gray-hero.jpg", alt: "Apple Watch Series 12 Space Gray wide-angle OLED display and side detail", fit: "cover" },
        tone: "light",
        layout: "split",
        metric: { value: "S11 Chip", label: "Private On-Wrist AI" },
        pills: ["Siri Recap", "Live Rewind", "Sound Recognition", "Zero Stored Audio"],
      },
      {
        id: "connectivity",
        label: "On the Go",
        title: "Connected, fast-charging, and ready across Ghana.",
        copy: "Take calls, check WhatsApp alerts, and leave your phone behind during runs with GPS + Cellular freedom. Fast charging reaches 80 percent in around 30 minutes so you move seamlessly from work in Airport City to overnight sleep tracking.",
        image: { src: "/products/colors/watch-s12/black-hero.jpg", alt: "Apple Watch Series 12 Jet Black multi-angle connectivity view", fit: "cover" },
        tone: "light",
        layout: "split",
        metric: { value: "80% in 30m", label: "Rapid Fast Charge" },
        pills: ["GPS + Cellular", "Emergency SOS", "Crash Detection", "50m Swimproof"],
      },
      {
        id: "craft",
        label: "Eight Stunning Finishes",
        title: "Pearl White ceramic, Jet Black aluminum, and polished titanium.",
        copy: "Choose from eight refined case finishes — including glossy Jet Black aluminum, featherlight aerospace titanium, and lustrous Pearl White ceramic — paired effortlessly with interchangeable Sport Loops, Milanese meshes, and dress straps.",
        image: { src: "/products/learn-more-editorial/watch-s12/bands-flatlay.jpg", alt: "Smartwatch case arranged beside woven champagne Milanese, olive braided, navy sport, and tan leather straps on pale limestone", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "8 Finishes", label: "Aluminum · Titanium · Ceramic" },
        pills: ["Pearl White Ceramic", "Jet Black Aluminum", "Polished Titanium", "Interchangeable Bands"],
      },
    ],
    finalImage: { src: "/products/learn-more-editorial/watch-s12/closing-finishes.jpg", alt: "Apple Watch Series 12 trio in Jet Black, Light Gold, and Satin Natural Titanium on studio mist", fit: "cover" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "A timepiece tailored to your everyday.",
      intro: "Apple Watch Series 12 brings advanced health insights, seamless connectivity, and all-day comfort together in our most refined wearable profile.",
      items: [
        {
          category: "DESIGN & DISPLAY",
          heading: "Ultra-thin case with wide-angle OLED.",
          description: "Nearly 10 percent thinner than previous generations with up to 40 percent brighter off-axis display viewing under bright outdoor sun.",
        },
        {
          category: "HEALTH SENSORS",
          heading: "Cardiovascular and sleep intelligence.",
          description: "Equipped with sleep apnea detection, ECG, blood oxygen estimation, high and low heart rate notifications, and depth and water temperature sensors.",
        },
        {
          category: "BATTERY & CHARGE",
          heading: "All-day battery with 30-minute fast charging.",
          description: "Up to 18 hours of typical use and up to 36 hours in Low Power Mode, reaching 80% charge in approximately 30 minutes with the included USB-C cable.",
        },
        {
          category: "LOCAL FULFILLMENT",
          heading: "Verified authentic inventory in Accra.",
          description: "Supplied brand new with full Apple manufacturer warranty, authentic accessories in-box, and immediate same-day pickup at Dome Pillar 2 or swift delivery across Ghana.",
        },
      ],
    },
  },
  "apple-watch-ultra-4": {
    slug: "apple-watch-ultra-4",
    name: "Apple Watch Ultra 4",
    eyebrow: "Rugged. Capable. Unstoppable.",
    tagline: "For the journey ahead.",
    buyPath: "/shop/buy-watch/apple-watch-ultra-4",
    hero: { src: `${campaign}/watch-ultra-4-hero.webp`, alt: "Apple Watch Ultra 4 titanium case and bezel close view", fit: "contain" },
    heroTone: "ink",
    highlights: [
      { label: "Titanium", title: "49mm corrosion-resistant aerospace titanium.", image: { src: "/products/colors/watch-ultra/black-titanium-ultra4-hero.jpg", alt: "Apple Watch Ultra 4 Black Titanium multi-angle studio hero", fit: "cover" }, tone: "light" },
      { label: "Display", title: "3000 nits edge-to-edge sapphire crystal.", image: { src: `${campaign}/watch-ultra-4-interface.webp`, alt: "Apple Watch Ultra 4 interface with high-contrast night mode", fit: "cover" }, tone: "light" },
      { label: "Action Button", title: "Tactile customization in International Orange.", image: { src: `${campaign}/watch-ultra-4-orange.webp`, alt: "Apple Watch Ultra 4 with rugged orange Alpine Loop", fit: "contain" }, tone: "light" },
      { label: "Endurance", title: "Up to 72 hours of battery in Low Power Mode.", image: { src: "/products/colors/watch-ultra/natural-titanium-ultra4-hero.jpg", alt: "Apple Watch Ultra 4 Natural Titanium Readiness display and bezel macro", fit: "cover" }, tone: "light" },
      { label: "Expedition", title: "Dual-frequency GPS and 100m water resistance.", image: { src: `${campaign}/watch-ultra-4-rugged.webp`, alt: "Apple Watch Ultra 4 expedition endurance" }, tone: "ink" },
    ],
    cinematicVideo: {
      src: "/videos/learn-more/watch-ultra-4-cinematic-20261011.mp4",
      poster: "/products/homepage/watch-ultra-4.webp",
      alt: "Apple Watch Ultra 4 rugged 49mm aerospace titanium in motion",
      eyebrow: "Extreme Environments",
      headline: "49mm of uncompromising titanium.",
      subheadline: "Built to endure tropical trails, Atlantic currents, and multi-day expeditions across Ghana.",
      aspectRatio: "16/9",
      isClean: true,
    },
    chapters: [
      {
        id: "titanium",
        label: "Titanium Armor",
        title: "Built for unforgiving environments and endurance.",
        copy: "Forged from corrosion-resistant 49mm aerospace-grade titanium, Ultra 4 features a raised bezel that completely protects the flat sapphire front crystal from direct edge impacts. It is engineered to withstand tropical downpours, coastal humidity, and demanding trail environments without compromise.",
        image: { src: "/products/colors/watch-ultra/black-titanium-ultra4-hero.jpg", alt: "Apple Watch Ultra 4 49mm Black Titanium studio detail", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "49mm", label: "Aerospace Titanium" },
        pills: ["Raised Bezel", "Flat Sapphire Crystal", "Corrosion Resistant"],
      },
      {
        id: "display",
        label: "3000 Nits Display",
        title: "Peak legibility under the brightest tropical sun.",
        copy: "The largest and brightest Apple Watch display ever peaks at an astonishing 3,000 nits, ensuring instant legibility whether you are running midday in Accra, hiking Mount Afadja, or out on the open Atlantic waters. Night Mode automatically engages in low light, shifting the display to crimson.",
        image: { src: `${campaign}/watch-ultra-4-interface.webp`, alt: "Close view of Apple Watch Ultra 4 tactile controls", fit: "cover" },
        tone: "light",
        layout: "split",
        metric: { value: "3000 nits", label: "Peak Outdoor Brightness" },
        pills: ["Automatic Night Mode", "Extreme Legibility", "Ultra-Wide Canvas"],
      },
      {
        id: "action",
        label: "Action Button",
        title: "Physical, instantaneous control you can count on.",
        copy: "The customizable Action button in International Orange offers direct, tactile control when starting workouts, marking GPS waypoints, or activating the 86-decibel emergency siren. Designed with a textured profile, it responds reliably even when wearing diving gloves or cycling mitts.",
        image: { src: `${campaign}/watch-ultra-4-orange.webp`, alt: "Apple Watch Ultra 4 International Orange Action button" },
        tone: "light",
        layout: "stage",
        metric: { value: "86 dB", label: "Audible Emergency Siren" },
        pills: ["International Orange", "Tactile Glove Grip", "Instant Workouts"],
      },
      {
        id: "endurance",
        label: "Battery Life",
        title: "Endurance to power multi-day expeditions.",
        copy: "With up to 36 hours of battery life during standard operation and up to 72 hours in Low Power Mode, Ultra 4 eliminates daily charging anxiety. Take weekend trips outside Accra to Cape Coast, Ada Foah, or the Volta region without ever having to pack a charging cable.",
        image: { src: "/products/colors/watch-ultra/natural-titanium-ultra4-hero.jpg", alt: "Apple Watch Ultra 4 Natural Titanium endurance and Readiness display", fit: "cover" },
        tone: "light",
        layout: "split",
        metric: { value: "Up to 72 hrs", label: "Low Power Endurance" },
        pills: ["36-Hour Standard", "Weekend Expeditions", "Fast Magnetic Charge"],
      },
      {
        id: "ocean",
        label: "Water & Ocean",
        title: "EN13319 certified dive computer on your wrist.",
        copy: "Certified to 100 meters water resistance and EN13319 standard for dive accessories, Ultra 4 incorporates a depth gauge accurate to 40 meters alongside a water temperature sensor. It transforms into a capable dive computer with the Oceanic+ app for recreational scuba and freediving.",
        image: { src: `${campaign}/watch-ultra-4-rugged.webp`, alt: "Apple Watch Ultra 4 waterproof depth resilience" },
        tone: "ink",
        layout: "stage",
        metric: { value: "100m", label: "Water Resistance" },
        pills: ["40m Depth Gauge", "Water Temperature Sensor", "Oceanic+ Dive App"],
      },
      {
        id: "bands",
        label: "Specialized Bands",
        title: "Alpine Loop, Trail Loop, and Ocean Band.",
        copy: "Choose from three specialized band styles: the seamless high-strength Alpine Loop with titanium G-hook, the featherlight elastic Trail Loop for runners, or the molded fluoroelastomer Ocean Band designed to securely fit over wetsuits. Each band is purpose-built for extreme conditions.",
        image: { src: "/products/colors/watch-bands/alpine-loop-olive.jpg", alt: "Apple Watch Ultra Olive Alpine Loop rugged band" },
        tone: "light",
        layout: "split",
        metric: { value: "3 Band Styles", label: "Specialized Fit" },
        pills: ["Titanium G-Hook", "Lightweight Elastic", "Fluoroelastomer Tube"],
      },
    ],
    finalImage: { src: `${campaign}/watch-ultra-4-orange.webp`, alt: "Apple Watch Ultra 4 in 49mm titanium with Alpine Loop" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Engineered for extreme performance.",
      intro: "Apple Watch Ultra 4 delivers unmatched durability, precision dual-frequency GPS, and long battery endurance for endurance athletes, outdoor explorers, and ocean adventurers.",
      items: [
        {
          category: "CASE & GLASS",
          heading: "49mm grade 5 titanium and sapphire crystal.",
          description: "Raised titanium bezel surrounds the flat sapphire crystal for unmatched impact resistance, dust tightness (IP6X), and water resistance to 100 meters.",
        },
        {
          category: "NAVIGATION & AUDIO",
          heading: "Precision dual-frequency GPS & 86dB siren.",
          description: "L1 and L5 GPS integration delivers exact route metrics in dense cityscapes and remote wilderness, paired with a dual-speaker system and an 86-decibel audible emergency siren.",
        },
        {
          category: "BATTERY ENDURANCE",
          heading: "Up to 72 hours in Low Power Mode.",
          description: "36 hours of normal battery endurance and up to 72 hours in Low Power Mode, with fast charging capable of restoring 80 percent capacity in approximately one hour.",
        },
        {
          category: "ACCRA FULFILLMENT",
          heading: "Same-day collection and nationwide delivery.",
          description: "Inspected and sealed with full manufacturer warranty. Collect immediately at Dome Pillar 2 in Accra or arrange tracked courier delivery anywhere in Ghana.",
        },
      ],
    },
  },
  "airpods-5": {
    slug: "airpods-5",
    name: "AirPods 5",
    eyebrow: "Pure Sound. Open Air.",
    tagline: "Iconic comfort. Now with Active Noise Cancellation.",
    buyPath: "/shop/buy-airpods/airpods-5",
    hero: { src: `${campaign}/airpods-5-product.webp`, alt: "AirPods 5 wireless earbuds resting in precision open USB-C charging case" },
    heroTone: "light",
    highlights: [
      { label: "Acoustics", title: "Custom distortion-reducing drivers and high-dynamic amplifier.", image: { src: "/products/airpods-redesign/hero-airpods-4-anc.webp", alt: "AirPods 5 contoured acoustic driver design" }, tone: "light" },
      { label: "Active Noise Cancellation", title: "Now available in an open-ear design for total focus.", image: { src: `${campaign}/airpods-5-earbuds.webp`, alt: "AirPods 5 precision-engineered acoustic vents and ports" }, tone: "ink" },
      { label: "Spatial Audio", title: "Dynamic head tracking places sound all around you.", image: { src: `${campaign}/airpods-5-lifestyle.webp`, alt: "AirPods 5 in-ear spatial audio listening" }, tone: "blue" },
      { label: "Wireless Case", title: "Compact USB-C case with built-in speaker for Find My.", image: { src: `${campaign}/airpods-5-front.webp`, alt: "AirPods 5 front-facing case with status LED" }, tone: "light" },
      { label: "Battery Life", title: "Up to 30 hours of total immersive listening time.", image: { src: `${campaign}/airpods-5-dark.webp`, alt: "AirPods 5 dark studio acoustic profile" }, tone: "ink" },
    ],
    chapters: [
      {
        id: "acoustics",
        label: "Acoustic Seal",
        title: "Sculpted for acoustic clarity.",
        copy: "Engineered with a newly contoured acoustic cavity, custom low-distortion driver, and high-dynamic-range amplifier, AirPods 5 deliver punchy bass, crystal-clear mids, and immaculate highs. The refined shape rests securely without intrusive pressure, creating a balanced acoustic seal across diverse ear geometries.",
        image: { src: "/products/airpods-redesign/compare-airpods-4-anc.webp", alt: "AirPods 5 precision sculpted open-ear profile" },
        tone: "light",
        layout: "stage",
        metric: { value: "Custom Driver", label: "High-Dynamic Amplifier" },
        pills: ["Deep Bass", "Shimmering Highs", "Acoustic Seal"],
      },
      {
        id: "anc",
        label: "Active Noise Cancellation",
        title: "Hear what you want. Silence what you don't.",
        copy: "For the first time in an open-ear design, AirPods 5 offer Active Noise Cancellation powered by the H2 chip. Advanced computational audio cancels ambient traffic noise, cafe rumble, and aircraft hum while Adaptive Audio and Transparency mode automatically blend environmental awareness when conversations begin.",
        image: { src: `${campaign}/airpods-5-earbuds.webp`, alt: "AirPods 5 dual acoustic microphones and noise-cancelling vents" },
        tone: "ink",
        layout: "split",
        metric: { value: "Active ANC", label: "Open-Ear Architecture" },
        pills: ["Adaptive Audio", "Transparency Mode", "Conversation Awareness"],
      },
      {
        id: "spatial",
        label: "Spatial Audio",
        title: "Surround sound calibrated to your motion.",
        copy: "Personalized Spatial Audio with dynamic head tracking transforms every playlist, podcast, and Apple TV movie into a private three-dimensional concert hall. Gyroscopes and accelerometers track your head movement so acoustic sources remain anchored in place, providing an astonishing sense of presence.",
        image: { src: `${campaign}/airpods-5-lifestyle.webp`, alt: "AirPods 5 personalized spatial audio listening experience" },
        tone: "blue",
        layout: "split",
        metric: { value: "3D Audio", label: "Dynamic Head Tracking" },
        pills: ["Dolby Atmos", "Personalized Profile", "True Immersion"],
      },
      {
        id: "case",
        label: "Engineered Case",
        title: "Smallest case ever. Wireless and Find My ready.",
        copy: "The redesigned charging case is over 10 percent smaller than previous generations yet packs full USB-C fast charging, wireless charging pad compatibility, and an integrated acoustic speaker that chirps loud, clear tones when locating your misplaced case via Find My across your home or office.",
        image: { src: `${campaign}/airpods-5-front.webp`, alt: "AirPods 5 compact wireless charging case with speaker grille" },
        tone: "light",
        layout: "stage",
        metric: { value: "10% Smaller", label: "Compact Case Volume" },
        pills: ["USB-C Fast Charging", "Qi Wireless Support", "Find My Speaker"],
      },
      {
        id: "h2-chip",
        label: "Apple Silicon",
        title: "The H2 chip. The brains behind the brilliance.",
        copy: "Powered by Apple's H2 audio processor, AirPods 5 unlock intelligent voice isolation that removes harsh wind and background street noise during phone calls across Accra. Enjoy ultra-low gaming latency, seamless automatic switching across Mac and iPhone, and instant hands-free Siri interactions.",
        image: { src: `${campaign}/airpods-5-dark.webp`, alt: "AirPods 5 advanced H2 processing architecture" },
        tone: "sage",
        layout: "split",
        metric: { value: "Apple H2", label: "Computational Audio" },
        pills: ["Voice Isolation", "Low Gaming Latency", "Automatic Device Switching"],
      },
      {
        id: "comfort",
        label: "Ergonomics",
        title: "Featherlight endurance for the entire day.",
        copy: "Refined through 50 million data points of 3D ear scans, the optimized geometry stays firmly positioned during vigorous workouts, busy commutes, and extended conference calls. Enjoy up to 30 hours of total playback with the pocketable case, ensuring your music stays continuous from dawn to dusk.",
        image: { src: `${campaign}/airpods-cases.webp`, alt: "AirPods 5 pocketable case profile" },
        tone: "plum",
        layout: "split",
        metric: { value: "30 Hours", label: "Total Listening Time" },
        pills: ["50M Data Points", "Ergonomic Fit", "All-Day Stamina"],
      },
    ],
    finalImage: { src: "/products/airpods-redesign/hero-airpods-4-anc.webp", alt: "AirPods 5 earbuds and compact USB-C charging case" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Effortless sound wherever you go.",
      intro: "AirPods 5 deliver refined acoustics, personalized spatial audio, and all-day battery life in an ultra-portable design built for seamless everyday listening.",
      items: [
        {
          category: "ACOUSTIC PERFORMANCE",
          heading: "Custom low-distortion drivers with H2 compute.",
          description: "The H2 silicon powers computational audio to adapt frequency curves in real time, delivering deep bass notes and shimmering high frequencies tailored precisely to your ear shape.",
        },
        {
          category: "ACTIVE NOISE CANCELLATION",
          heading: "Open-ear ANC with Adaptive Audio.",
          description: "Select the ANC edition to silence background city rumble while Adaptive Audio and Conversation Awareness smoothly lower media volume whenever you speak to someone nearby.",
        },
        {
          category: "POCKET-SIZED ENDURANCE",
          heading: "Universal USB-C and wireless charging.",
          description: "Recharge quickly via universal USB-C or snap onto Apple Watch chargers and Qi wireless pads. Up to 30 hours of listening time with the case ensures uncompromised all-day stamina.",
        },
        {
          category: "ACCRA FULFILLMENT & TRUST",
          heading: "Authentic Apple warranty and local Dome pickup.",
          description: "Every unit purchased from Buy & Sell GH includes authentic Apple international warranty, free inspection and pickup at Dome Pillar 2, Accra, or rapid doorstep delivery with Momo confirmation.",
        },
      ],
    },
  },
  "airpods-pro-3": {
    slug: "airpods-pro-3",
    name: "AirPods Pro 3",
    eyebrow: "Sound made personal",
    tagline: "Premium sound. A more immersive experience.",
    buyPath: "/shop/buy-airpods/airpods-pro-3",
    buyLabel: "Buy",
    hero: { src: airpodsPro3Apple, alt: "AirPods Pro 3 earbuds and open MagSafe Charging Case" },
    heroTone: "light",
    highlights: [
      { label: "Sound", title: "Rich audio shaped by Adaptive EQ and the H2 chip.", image: { src: "/products/airpods-redesign/compare-airpods-pro-3.webp", alt: "AirPods Pro 3 earbuds precision acoustic angle" }, tone: "light" },
      { label: "Focus", title: "Active Noise Cancellation helps quiet your surroundings.", image: { src: airpodsPro3AncDark, alt: "AirPods Pro 3 floating in dramatic dark acoustic lighting", fit: "cover" }, tone: "ink" },
      { label: "Fit", title: "Five ear-tip sizes help you find a comfortable seal.", image: { src: "/products/learn-more-editorial/airpods-pro-3/eartip-acoustic-macro.jpg", alt: "Studio macro of glossy white in-ear wireless earbuds showing precision acoustic vents and translucent silicone ear tips", fit: "cover" }, tone: "light" },
      { label: "Battery", title: "Up to 8 hours with ANC; up to 24 with the case.", image: { src: airpodsPro3CaseStudio, alt: "AirPods Pro 3 open MagSafe Charging Case with USB-C cable" }, tone: "light" },
      { label: "Workouts", title: "A heart rate sensor can track supported workouts.", image: { src: "/products/airpods-redesign/feature-workout.webp", alt: "AirPods Pro 3 earbuds with built-in heart rate sensing", fit: "cover" }, tone: "ink" },
    ],
    cinematicVideo: {
      src: "/videos/homepage/airpods-pro-3-lifestyle.mp4",
      mobileSrc: "/videos/homepage/airpods-pro-3-lifestyle-mobile.mp4",
      poster: "/videos/homepage/airpods-pro-3-lifestyle-poster.webp",
      alt: "AirPods Pro 3 in a cinematic listening scene",
      eyebrow: "Acoustic Immersion",
      headline: "Sound sculpted for movement.",
      subheadline: "Precision acoustic seal meets next-generation computational audio.",
      aspectRatio: "16/9",
      isClean: true,
      fit: "cover",
    },
    chapters: [
      {
        id: "pro3-sound",
        label: "Multiport Acoustic Architecture",
        title: "Deeper bass, wider soundstage, vivid vocal clarity.",
        copy: "Powered by the Apple-designed H2 chip and a completely redesigned multiport acoustic architecture, AirPods Pro 3 deliver breathtaking three-dimensional Personalized Spatial Audio alongside next-generation Adaptive EQ tuned to your unique ear geometry.",
        image: { src: "/products/learn-more-editorial/airpods-pro-3/eartip-acoustic-macro.jpg", alt: "Macro studio detail of AirPods Pro 3 contoured silicone ear tips and woven black acoustic vents", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "Up to 2×", label: "More Active Noise Cancellation" },
        pills: ["Apple H2 Chip", "Multiport Acoustics", "Next-Gen Adaptive EQ", "Personalized Volume"],
      },
      {
        id: "pro3-anc",
        label: "Intelligent Noise Control",
        title: "The world's best in-ear Active Noise Cancellation.",
        copy: "Ultra-low-noise microphones and computational audio remove up to 2x more unwanted noise than AirPods Pro 2, while five all-new ear tips — including an XXS size — deliver a secure acoustic seal. Adaptive Audio, Voice Isolation, and Conversation Awareness adapt effortlessly to every space.",
        image: { src: airpodsPro3AncDark, alt: "AirPods Pro 3 earbuds in studio noise-cancellation view", fit: "cover" },
        tone: "ink",
        layout: "split",
        metric: { value: "5 Sizes", label: "All-New Tips Incl. XXS" },
        pills: ["Ultra-Low-Noise Mics", "Adaptive Audio", "Conversation Awareness", "Voice Isolation"],
      },
      {
        id: "pro3-fitness",
        label: "Fitness & Hearing Health",
        title: "Workout heart rate sensing and end-to-end hearing health.",
        copy: "Invisible LEDs pulsing 256 times per second fuse with accelerometer data to measure heart rate and calories burned during workouts. Meanwhile, end-to-end Hearing Health brings a scientifically validated Hearing Test, Hearing Protection, and up to 10 hours of Transparency Hearing Aid battery life.",
        image: { src: "/products/airpods-redesign/feature-workout.webp", alt: "AirPods Pro 3 heart rate sensing during workouts" },
        tone: "blue",
        layout: "split",
        metric: { value: "256 Hz", label: "Optical Heart Rate Sensing" },
        pills: ["Workout Heart Rate", "Hearing Test & Aid", "10hr Transparency", "IP57 Sweat & Dust"],
      },
      {
        id: "pro3-experience",
        label: "Live Translation & Precision Finding",
        title: "Smart everyday magic — and 1.5x Precision Finding range.",
        copy: "Bridge conversations effortlessly with Live Translation powered by Apple Intelligence, trigger camera controls from the stem, and locate your MagSafe Charging Case faster than ever thanks to next-generation Ultra Wideband technology with 1.5x Precision Finding distance.",
        image: { src: "/products/airpods-redesign/feature-clarity.webp", alt: "AirPods Pro 3 Live Translation and crystal-clear Voice Isolation" },
        tone: "light",
        layout: "stage",
        metric: { value: "1.5× UWB", label: "Precision Finding Range" },
        pills: ["Live Translation", "Stem Camera Control", "Built-In Case Speaker", "USB-C & MagSafe"],
      },
    ],
    finalImage: { src: airpodsPro3Catalogue, alt: "AirPods Pro 3 and MagSafe Charging Case final product view" },
    information: {
      eyebrow: "BEFORE YOU CHOOSE",
      title: "The details that make a difference.",
      intro: "Battery figures are Apple's test maxima. Feature support depends on device, software, language and region; confirm the current local price and availability before ordering.",
      items: [
        {
          category: "BATTERY & CHARGING",
          heading: "Listen longer, charge your way.",
          description: "Apple rates AirPods Pro 3 for up to 8 hours with ANC on one charge and up to 24 hours with the case. The case charges via USB-C, MagSafe, Apple Watch or Qi-certified chargers; the USB-C cable is sold separately.",
        },
        {
          category: "CONNECTIVITY",
          heading: "Ready for your Apple setup.",
          description: "Bluetooth 5.3 handles wireless audio. Pairing and ecosystem features are most complete with compatible Apple devices on current software. Other Bluetooth devices can play audio, but some AirPods features may be limited.",
        },
        {
          category: "ADDITIONAL CAPABILITIES",
          heading: "More than listening.",
          description: "A built-in heart rate sensor supports workouts with compatible devices. Hearing features and Live Translation also exist for this model, but require supported software and may be restricted by country, language or eligibility.",
        },
        {
          category: "WHO IT IS FOR",
          heading: "For listeners who value focus and fit.",
          description: "AirPods Pro 3 suit people who want in-ear noise cancellation, adjustable tips, strong call controls and an easy Apple-device experience. If you prefer an open fit or use mostly non-Apple devices, compare those trade-offs before buying.",
        },
      ],
    },
  },
  "macbook-air": {
    slug: "macbook-air",
    name: "MacBook Air",
    eyebrow: "MIGHT TAKES FLIGHT · M4 & M5",
    tagline: "Supercharged by Apple Silicon. Strikingly thin, silent, and built for AI.",
    buyPath: "/shop/buy-mac/macbook-air",
    hero: { src: macbookAir13M4Catalogue, alt: "MacBook Air Liquid Retina display in Sky Blue and Midnight aluminum chassis" },
    heroTone: "light",
    highlights: [
      { label: "Apple Silicon", title: "Supercharged by M4 & M5 for blazing productivity and AI apps.", image: { src: "/products/colors/macbook-air/midnight-open.webp", alt: "MacBook Air open in Midnight aluminum finish", fit: "cover" }, tone: "light" },
      { label: "Four Colors", title: "Sky Blue, Silver, Starlight, and Midnight in under half an inch.", image: { src: "/products/colors/macbook-air/sky-blue-lid.webp", alt: "MacBook Air anodized Sky Blue aluminum lid", fit: "cover" }, tone: "blue" },
      { label: "18-Hour Battery", title: "Fanless silence and up to 18 hours of untethered power.", image: { src: "/products/colors/macbook-air/starlight-open.webp", alt: "MacBook Air open in warm Starlight finish", fit: "cover" }, tone: "light" },
      { label: "12MP Center Stage", title: "Stay centered on video calls with Desk View and Spatial Audio.", image: { src: "/products/colors/macbook-air/silver-open.jpg", alt: "MacBook Air Silver 12MP Center Stage camera and Liquid Retina screen", fit: "cover" }, tone: "light" },
      { label: "MagSafe & Ports", title: "MagSafe 3, dual Thunderbolt 4, and Touch ID security.", image: { src: "/products/learn-more-editorial/macbook-air/thin-profile-macro.jpg", alt: "Studio side-profile macro of razor-thin Sky Blue anodized aluminum laptop with 5-pin MagSafe 3 and dual USB-C ports", fit: "cover" }, tone: "blue" },
    ],
    chapters: [
      {
        id: "craftsmanship",
        label: "Aerospace Aluminum",
        title: "Strikingly thin. Built to last.",
        copy: "Measuring less than half an inch thin, MacBook Air is precision-machined from 100 percent recycled aerospace-grade aluminum. It slides weightlessly into your bag while delivering the rigid, flex-free unibody durability required for demanding daily commutes across Greater Accra.",
        image: { src: "/products/colors/macbook-air/midnight-lid.webp", alt: "MacBook Air Midnight anodized unibody aluminum lid", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "11.5 mm", label: "Ultra-Thin Unibody" },
        pills: ["100% Recycled Aluminum", "Midnight Anodization", "Featherlight Portability"],
      },
      {
        id: "display",
        label: "Liquid Retina",
        title: "A brilliant window for your ideas.",
        copy: "The stunning Liquid Retina display supports 1 billion colors, 500 nits of peak brightness, and P3 wide color gamut. Whether reviewing high-resolution photographic shoots, editing 4K footage, or drafting complex proposals, contrast is deep and text is razor-sharp.",
        image: { src: `${campaign}/macbook-air-cutout.webp`, alt: "MacBook Air Liquid Retina display screen" },
        tone: "blue",
        layout: "split",
        metric: { value: "500 nits", label: "Peak Display Brightness" },
        pills: ["1 Billion Colors", "P3 Wide Color", "Razor-Sharp Text"],
      },
      {
        id: "thermal",
        label: "Fanless Silence",
        title: "Total quiet. Zero distraction.",
        copy: "Thanks to the remarkable power efficiency of Apple Silicon, MacBook Air stays completely cool and whisper-quiet without a cooling fan. Tackle heavy multi-tab web research, photo libraries, and intensive coding sessions in complete, uninterrupted acoustic peace.",
        image: { src: "/products/colors/macbook-air/starlight-lid.webp", alt: "MacBook Air Starlight seamless fanless unibody shell", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "0 dB", label: "Silent Fanless Architecture" },
        pills: ["Whisper Quiet", "Cool Efficiency", "Zero Distractions"],
      },
      {
        id: "workflow",
        label: "Everyday Ambition",
        title: "Portable work for study and creative projects.",
        copy: "From student lecture halls at Legon to tech hubs across Osu, Airport City, and Ridge, MacBook Air delivers all-day 18-hour battery endurance. Work untethered through power fluctuations with full confidence and trusted warranty support from Buy & Sell GH in Dome Pillar 2.",
        image: { src: "/products/learn-more-editorial/macbook-air/portability-travel-lifestyle.jpg", alt: "Starlight MacBook Air open on a sunlit travertine table in a warm glass-and-timber Accra lounge", fit: "cover" },
        tone: "light",
        layout: "split",
        metric: { value: "18 Hours", label: "Battery Endurance" },
        pills: ["8-Core CPU", "Up to 10-Core GPU", "Apple Intelligence"],
      },
      {
        id: "connectivity",
        label: "MagSafe & Ports",
        title: "Snap into power. Connect to everything.",
        copy: "The color-matched MagSafe 3 charging port releases safely if stepped on, protecting your investment. With two ultra-fast Thunderbolt ports available for external 6K studio displays and rapid NVMe storage arrays, your desktop workspace expands effortlessly.",
        image: { src: "/products/learn-more-editorial/macbook-air/thin-profile-macro.jpg", alt: "Sky Blue MacBook Air ultra-thin side edge featuring recessed MagSafe 3 and two Thunderbolt USB-C ports", fit: "cover" },
        tone: "blue",
        layout: "stage",
        metric: { value: "40 Gb/s", label: "Thunderbolt Speed" },
        pills: ["MagSafe 3 Connector", "Dual External Displays", "Headphone Jack"],
      },
      {
        id: "two-sizes",
        label: "13-inch & 15-inch",
        title: "Two perfect sizes. One seamless experience.",
        copy: "Choose the featherlight 13-inch model for unmatched everyday portability, or step up to the expansive 15-inch canvas for effortless side-by-side window multitasking and a room-filling six-speaker sound system with force-cancelling woofers.",
        image: { src: "/products/mac-redesign/lineup-macbook-air-15.webp", alt: "MacBook Air 13-inch and 15-inch displays side by side" },
        tone: "blue",
        layout: "split",
        metric: { value: "13\" & 15\"", label: "Liquid Retina Sizes" },
        pills: ["Six-Speaker Sound", "Force-Cancelling Woofers", "1080p FaceTime HD"],
      },
    ],
    finalImage: { src: "/products/colors/macbook-air/silver-lid.jpg", alt: "MacBook Air Silver anodized aluminum unibody", fit: "cover" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Lightweight design. Heavyweight capability.",
      intro: "MacBook Air combines an ultra-thin unibody aluminum design, brilliant Liquid Retina display, and silent fanless performance for work, study, and creativity on the move.",
      items: [
        {
          category: "PORTABILITY",
          heading: "Under half an inch thin.",
          description: "An all-aluminum unibody enclosure pairs striking durability with featherlight weight, making it effortless to carry between meeting rooms, coffee shops, and travel destinations.",
        },
        {
          category: "DISPLAY & SOUND",
          heading: "Vibrant Liquid Retina immersion.",
          description: "Support for 1 billion colors, 500 nits of peak brightness, and razor-sharp text ensures your designs, films, and spreadsheets look rich and true to life.",
        },
        {
          category: "PERFORMANCE",
          heading: "Silent, fanless efficiency.",
          description: "Advanced Apple Silicon delivers responsive app launches and effortless multitasking without a whisper of fan noise, staying cool and quiet through demanding projects.",
        },
        {
          category: "BATTERY & PORTS",
          heading: "All-day battery confidence.",
          description: "Work untethered for up to 18 hours on a single charge. MagSafe charging frees up two high-speed Thunderbolt ports for high-resolution external monitors and fast storage.",
        },
      ],
    },
  },
  "macbook-pro": {
    slug: "macbook-pro",
    name: "MacBook Pro",
    eyebrow: "Mind-blowing. Head-turning.",
    tagline: "A work of smart. Pro power beyond limits.",
    buyPath: "/shop/buy-mac/macbook-pro",
    hero: { src: macbookPro14M4Catalogue, alt: "MacBook Pro Liquid Retina XDR display in Space Black enclosure" },
    heroTone: "light",
    highlights: [
      { label: "Liquid Retina XDR", title: "Up to 1600 nits peak HDR. 120Hz ProMotion precision.", image: { src: "/products/colors/macbook-pro/space-black-open.webp", alt: "MacBook Pro Space Black open showing vivid Liquid Retina XDR display", fit: "cover" }, tone: "light" },
      { label: "Apple Silicon", title: "M4, M4 Pro, and M4 Max. Extreme multithreaded compute.", image: { src: `${campaign}/macbook-pro-cutout.webp`, alt: "MacBook Pro workstation in Space Black" }, tone: "ink" },
      { label: "Enclosure", title: "Space Black with breakthrough anodization seal.", image: { src: "/products/colors/macbook-pro/space-black-lid.webp", alt: "MacBook Pro anodized Space Black aluminum enclosure", fit: "cover" }, tone: "light" },
      { label: "Battery Life", title: "Up to 24 hours. The longest battery life in a Mac ever.", image: { src: "/products/colors/macbook-pro/silver-open.webp", alt: "MacBook Pro Silver open workstation all-day battery", fit: "cover" }, tone: "light" },
      { label: "Pro I/O", title: "Thunderbolt 5, HDMI 8K, SDXC card slot, MagSafe 3.", image: { src: "/products/colors/accessories/magsafe3-cable-space-black-main.jpg", alt: "Space Black woven MagSafe 3 pro charging cable" }, tone: "light" },
    ],
    chapters: [
      {
        id: "silicon",
        label: "Apple Silicon",
        title: "M4 family. Monumental speed and graphics power.",
        copy: "Engineered with advanced 3-nanometer architecture, the M4 family brings staggering CPU performance and next-generation GPU compute with hardware-accelerated ray tracing. Render complex 3D scenes, compile massive codebases, and edit multiple streams of 8K ProRes video with effortless fluidity.",
        image: { src: "/products/colors/macbook-pro/space-black-open.webp", alt: "MacBook Pro Space Black Liquid Retina XDR workstation performance", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "Up to 16-Core", label: "CPU Performance" },
        pills: ["Hardware Ray Tracing", "Up to 40-Core GPU", "Up to 128GB Unified Memory", "Apple Intelligence"],
      },
      {
        id: "display",
        label: "Liquid Retina XDR",
        title: "Extreme Dynamic Range. Uncompromised precision.",
        copy: "The Liquid Retina XDR display delivers 1000 nits of sustained full-screen brightness, 1600 nits of peak HDR brightness, and an extraordinary 1,000,000:1 contrast ratio. ProMotion dynamically adjusts refresh rates up to 120Hz for silky-smooth scrolling and responsive video playback in any studio lighting.",
        image: { src: "/products/colors/macbook-pro/silver-open.webp", alt: "MacBook Pro Silver Liquid Retina XDR display", fit: "cover" },
        tone: "blue",
        layout: "split",
        metric: { value: "1600 nits", label: "Peak HDR Brightness" },
        pills: ["Extreme Dynamic Range", "120Hz ProMotion", "1,000,000:1 Contrast", "P3 Wide Color"],
      },
      {
        id: "thermal",
        label: "Endurance & Thermal",
        title: "Up to 24 hours of battery. Cool, relentless performance.",
        copy: "MacBook Pro delivers the longest battery life ever in a Mac — up to 24 hours of untethered stamina. Advanced thermal architecture moves air quietly to sustain maximum peak performance without thermal throttling, whether plugged into studio power or working remotely across Accra.",
        image: { src: "/products/colors/macbook-pro/space-black-lid.webp", alt: "MacBook Pro Space Black precision anodized enclosure", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "Up to 24 Hrs", label: "Battery Life" },
        pills: ["Sustained Pro Performance", "Quiet Thermal Design", "Fast-Charge to 50% in 30 Mins"],
      },
      {
        id: "ports",
        label: "Pro Connectivity",
        title: "Thunderbolt 5, HDMI, SDXC, and MagSafe 3.",
        copy: "Connect all your professional peripherals with zero dongles. MacBook Pro features three Thunderbolt 5 ports capable of transfer speeds up to 120 Gb/s, an HDMI port supporting up to 8K resolution, an SDXC card slot for fast photo and video ingest, a headphone jack, and MagSafe 3 high-speed charging.",
        image: { src: "/products/colors/accessories/magsafe3-cable-space-black-detail.jpg", alt: "Space Black MagSafe 3 magnetic power connector for MacBook Pro" },
        tone: "light",
        layout: "split",
        metric: { value: "120 Gb/s", label: "Thunderbolt 5 Speed" },
        pills: ["Thunderbolt 5", "HDMI 8K Support", "SDXC Card Slot", "MagSafe 3 Fast Charge"],
      },
      {
        id: "sizes",
        label: "14-inch & 16-inch",
        title: "Two sizes. Pure workstation mastery.",
        copy: "The 14-inch MacBook Pro delivers immense pro power in a remarkably portable form factor for mobile developers and videographers. The 16-inch model provides the largest canvas and maximum acoustic performance with a studio-quality three-mic array and six-speaker sound system.",
        image: { src: "/products/mac-redesign/lineup-macbook-pro-16.webp", alt: "MacBook Pro 16-inch workstation profile" },
        tone: "blue",
        layout: "split",
        metric: { value: "14\" & 16\"", label: "Pro Canvas Dimensions" },
        pills: ["Studio Three-Mic Array", "Six-Speaker Sound System", "Spatial Audio Support"],
      },
    ],
    finalImage: { src: "/products/colors/macbook-pro/silver-lid.webp", alt: "MacBook Pro Silver precision unibody finish", fit: "cover" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Engineered without compromise for extreme workloads.",
      intro: "MacBook Pro combines ground-breaking M4-series Apple Silicon, brilliant Liquid Retina XDR displays, up to 24 hours of battery life, and complete pro connectivity for creators and developers in Ghana.",
      items: [
        {
          category: "TARGET WORKLOADS",
          heading: "Built for developers, 3D artists, and creators.",
          description: "Whether compiling millions of lines of code, grading 8K HDR color profiles, or training machine learning models, MacBook Pro provides the sustained compute headroom and unified memory ceiling to work without compromise.",
        },
        {
          category: "LIQUID RETINA XDR",
          heading: "Mastering color and contrast with 120Hz ProMotion.",
          description: "Mini-LED backlight technology powers 1000 nits full-screen sustained brightness and 1600 nits peak HDR. True Tone and factory reference modes guarantee color accuracy across photography, print, and cinema.",
        },
        {
          category: "BATTERY & CONNECTIVITY",
          heading: "Longest Mac battery life with Thunderbolt 5.",
          description: "Work up to 24 hours on battery without performance drop. Drive multiple 6K and 8K external displays via high-bandwidth Thunderbolt 5 and HDMI ports, with MagSafe 3 ensuring quick, secure charging.",
        },
        {
          category: "ACCRA FULFILLMENT & TRUST",
          heading: "Same-day delivery with genuine Apple warranty.",
          description: "Every MacBook Pro purchased through Buy & Sell GH is guaranteed 100% genuine Apple hardware backed by our local technical team, with in-person pickup at Dome Pillar 2 or doorstep delivery across Accra.",
        },
      ],
    },
  },
  "mac-mini": {
    slug: "mac-mini",
    name: "Mac mini",
    eyebrow: "Mac mini with M6 or M5 Pro",
    tagline: "Small on your desk. Big in your day.",
    buyPath: "/shop/buy-mac/mac-mini",
    buyLabel: "Pre-order",
    hero: { src: macMiniHero, alt: "Silver Mac mini desktop computer shown from the front" },
    heroTone: "light",
    highlights: [
      { label: "Form Factor", title: "5×5 inch ultra-compact footprint.", image: { src: "/products/mac-redesign/lineup-mac-mini.webp", alt: "Compact silver Mac mini desktop" }, tone: "light" },
      { label: "At hand", title: "Front-facing USB-C and audio jack.", image: { src: `${homepage}/mac-mini-device.jpg`, alt: "Mac mini front with visible USB-C and headphone connections", fit: "cover" }, tone: "light" },
      { label: "Workspace", title: "A desktop that leaves room for your setup.", image: { src: "/products/mac-redesign/essentials-desktop-studio.webp", alt: "Mac mini paired cleanly with Studio Display" }, tone: "light" },
      { label: "Performance", title: "Choose M6 or M5 Pro for your workload.", image: { src: macMiniDetail, alt: "Silver Mac mini desktop computer", fit: "cover" }, tone: "ink" },
      { label: "Displays", title: "Connect up to three external displays.", image: { src: "/products/colors/accessories/magic-keyboard-touch-id-white-keys-front.jpg", alt: "Wireless Magic Keyboard with Touch ID for Mac mini workspace" }, tone: "light" },
    ],
    chapters: [
      {
        id: "footprint",
        label: "Design",
        title: "Astonishing 5×5-inch aluminum enclosure.",
        copy: "The five-inch-square aluminum enclosure is the computer itself, not a display. Its compact shape leaves more desk space for the monitor and accessories you choose, while the front ports keep frequently used connections within reach.",
        image: { src: macMiniDetail, alt: "Silver Mac mini compact desktop render", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "5 × 5 in", label: "Ultra-Compact Footprint" },
        pills: ["Silver Aluminum", "Five-Inch Square", "Bring Your Own Display"],
      },
      {
        id: "thermal",
        label: "Thermal Innovation",
        title: "Compact computing without the tower.",
        copy: "Mac mini places its processor, memory, storage and cooling system inside a small desktop enclosure. That keeps the computer off your main work surface, so you can devote more room to a screen, keyboard and the tools your work needs.",
        image: { src: "/products/mac-redesign/essentials-desktop-studio.webp", alt: "Mac mini alongside Studio Display in a clean desk arrangement" },
        tone: "light",
        layout: "split",
        metric: { value: "5 × 5 in", label: "Desktop Enclosure" },
        pills: ["Compact Setup", "Integrated Cooling", "Flexible Workspace"],
      },
      {
        id: "silicon",
        label: "Apple Silicon",
        title: "Apple Silicon for everyday and pro work.",
        copy: "The M6 option is suited to everyday productivity and creative tasks; M5 Pro offers more headroom for demanding video, development and graphics workflows. Both use Apple Silicon, so the chip, memory and macOS work together in one compact desktop.",
        image: { src: "/products/mac-redesign/essentials-mac-accessories.webp", alt: "Mac desktop accessories and Apple Silicon studio kit" },
        tone: "sage",
        layout: "stage",
        metric: { value: "M6 / M5 Pro", label: "Apple Silicon Options" },
        pills: ["Unified Memory", "Hardware Ray Tracing", "Media Engine"],
      },
      {
        id: "io",
        label: "Front & Rear I/O",
        title: "Convenient front-facing ports and versatile rear I/O.",
        copy: "Two front USB-C ports and a headphone jack make temporary accessories easy to reach. At the back, HDMI, Ethernet and three Thunderbolt ports connect your display, network and fast storage; the Thunderbolt generation depends on the chip you select.",
        image: { src: `${homepage}/mac-mini-device.jpg`, alt: "Mac mini front ports visible while held in a hand", fit: "cover" },
        tone: "blue",
        layout: "split",
        metric: { value: "Front + Rear", label: "Comprehensive I/O" },
        pills: ["Thunderbolt 4 or 5", "HDMI", "2.5Gb Ethernet", "Front USB-C"],
      },
      {
        id: "multidisplay",
        label: "Displays",
        title: "Power up to three external high-resolution displays.",
        copy: "Mac mini supports up to three external displays, with the precise resolutions and connection combinations depending on M6 or M5 Pro. More screens can keep editing timelines, research and communication visible together; choose monitors and cables to match your setup.",
        image: { src: "/products/colors/accessories/magic-trackpad-white-top.jpg", alt: "White Magic Trackpad for multi-display macOS navigation" },
        tone: "light",
        layout: "split",
        metric: { value: "Up to 3", label: "External Displays" },
        pills: ["Up to Three Displays", "Thunderbolt", "HDMI"],
      },
      {
        id: "memory-storage",
        label: "Memory & Storage",
        title: "Choose the capacity that fits your work.",
        copy: "Unified memory is shared by the CPU and GPU, helping apps work efficiently with the same data. SSD storage holds macOS, apps and files. Available capacities vary by chip, so consider your largest projects and how long you plan to keep them before choosing a configuration.",
        image: { src: "/products/colors/accessories/magic-mouse-white-angled.jpg", alt: "White Magic Mouse paired cleanly with compact desktop setups" },
        tone: "sage",
        layout: "stage",
        metric: { value: "16–64GB", label: "Memory by Configuration" },
        pills: ["Unified Memory", "SSD Storage", "Choose Before Ordering"],
      },
    ],
    finalImage: { src: macMiniHero, alt: "Compact silver Mac mini desktop computer" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Small footprint. Boundless capability.",
      intro: "Mac mini pairs a small desktop enclosure with flexible connectivity. Here is what to know before choosing your chip and setup.",
      items: [
        {
          category: "WHO IT IS FOR",
          heading: "A flexible desktop for work and creativity.",
          description: "Mac mini suits people who want a fixed workspace for study, office tasks, development or creative projects. Choose M6 for broad everyday use or discuss M5 Pro when your apps and projects need more performance headroom.",
        },
        {
          category: "MACOS & PRODUCTIVITY",
          heading: "The familiar Mac workspace.",
          description: "macOS brings built-in apps for browsing, documents, messaging and media alongside third-party creative and professional software. Its windowing and file tools help organize daily work across one or several displays.",
        },
        {
          category: "CREATIVE WORKFLOWS",
          heading: "Build a desk around your tools.",
          description: "Connect your display, external drives, audio equipment and other peripherals around the Mac mini. Apple Silicon's media engine and graphics capabilities can support editing and design work; performance depends on the chip and configuration.",
        },
        {
          category: "BEFORE YOU BUY",
          heading: "Plan the complete setup.",
          description: "Mac mini includes the computer and power cord, not a display, keyboard or mouse. Confirm the monitor connections you need, your preferred memory and storage, and any Apple ecosystem features you use before submitting a configuration enquiry.",
        },
      ],
    },
  },
  "ipad-air": {
    slug: "ipad-air",
    name: "iPad Air",
    eyebrow: "WHOOSH · SUPERCHARGED BY M4",
    tagline: "11-inch and 13-inch Liquid Retina. Now with M4, Wi-Fi 7, and Apple Intelligence.",
    buyPath: "/shop/buy-ipad/ipad-air",
    hero: { src: ipadAirWhite, alt: "iPad Air front and rear views on a white background" },
    heroTone: "light",
    highlights: [
      { label: "M4 Powerhouse", title: "Lightning-fast M4 chip with 50% more unified memory and ray tracing.", image: { src: ipadAirBlueWhite, alt: "Blue iPad Air powered by M4" }, tone: "light" },
      { label: "Two Sizes", title: "11-inch portability or expansive 13-inch Liquid Retina canvas.", image: { src: "/products/colors/ipad-air/starlight-13-studio.jpg", alt: "13-inch iPad Air Starlight expansive Liquid Retina canvas" }, tone: "light" },
      { label: "Wi-Fi 7 & N1", title: "Far faster wireless with Wi-Fi 7, Bluetooth 6, and Thread via N1.", image: { src: "/products/colors/ipad-air/space-gray-13-studio.jpg", alt: "iPad Air Space Gray fast wireless connectivity" }, tone: "sage" },
      { label: "Apple Pencil Pro", title: "Squeeze, barrel roll, and haptics for boundless artistry.", image: { src: "/products/learn-more-editorial/ipad-air/creative-pencil-studio.jpg", alt: "Sky Blue iPad Air displaying painterly watercolor strokes beside a docked Apple Pencil on a sunlit architectural desk", fit: "cover" }, tone: "blue" },
      { label: "Magic Keyboard", title: "Floating cantilever typing with 14-key function row and trackpad.", image: { src: "/products/learn-more-editorial/ipad-air/keyboard-workspace.jpg", alt: "Starlight iPad Air floating magnetically on a white cantilevered Magic Keyboard against pure black", fit: "cover" }, tone: "ink" },
    ],
    chapters: [
      {
        id: "canvas",
        label: "Canvas",
        title: "Two sizes. Brilliant Liquid Retina displays.",
        copy: "Choose between the ultraportable 11-inch model and the expansive all-new 13-inch display offering 30 percent more viewable area. Built with an anti-reflective coating, P3 wide color gamut, and True Tone technology, every document, sketch, and film looks razor-sharp in any indoor or outdoor Ghanaian light.",
        image: { src: "/products/colors/ipad-air/blue-13-studio.jpg", alt: "13-inch Blue iPad Air Liquid Retina display" },
        tone: "light",
        layout: "stage",
        metric: { value: "11\" & 13\"", label: "Liquid Retina Options" },
        pills: ["500 Nits Brightness", "P3 Wide Color", "Anti-Reflective Glass"],
      },
      {
        id: "silicon",
        label: "Silicon",
        title: "M-Series power engineered for Apple Intelligence.",
        copy: "Driven by an 8-core CPU and 10-core GPU, iPad Air speeds through demanding tasks like 4K multi-stream video editing, architectural 3D rendering in SketchUp, and fluid gaming. The dedicated 16-core Neural Engine accelerates on-device AI workflows with instant responsiveness while maintaining true all-day battery endurance.",
        image: { src: `${campaign}/ipad-air-13.webp`, alt: "13-inch iPad Air M-Series creative canvas" },
        tone: "sage",
        layout: "split",
        metric: { value: "M-Series", label: "Pro-Class Silicon" },
        pills: ["8-Core CPU", "10-Core GPU", "16-Core Neural Engine", "Apple Intelligence"],
      },
      {
        id: "pencil",
        label: "Input",
        title: "Apple Pencil Pro. Magic at your fingertips.",
        copy: "Unlock unprecedented creative control with squeeze sensing, barrel roll rotation for precision calligraphy, and tactile haptic feedback that simulates traditional drawing media. Magnetic pairing and charging keep your Apple Pencil Pro permanently mounted and charged for instant brainstorming.",
        image: { src: "/products/learn-more-editorial/ipad-air/creative-pencil-studio.jpg", alt: "Sunlit oak creative studio desk with Sky Blue iPad Air and magnetically docked Apple Pencil", fit: "cover" },
        tone: "blue",
        layout: "split",
        metric: { value: "Haptic", label: "Tactile Sensory Feedback" },
        pills: ["Squeeze Gesture", "Barrel Roll Gyroscope", "Magnetic Charging", "Find My"],
      },
      {
        id: "keyboard",
        label: "Workstation",
        title: "Magic Keyboard. Complete laptop versatility.",
        copy: "Snap iPad Air onto the floating cantilever Magic Keyboard to instantly transition into a dedicated production workstation. Enjoy backlit scissor-switch keys with 1mm travel, a dedicated 14-key function row, pass-through USB-C charging, and a responsive glass trackpad that makes spreadsheet editing and typing effortless.",
        image: { src: "/products/learn-more-editorial/ipad-air/keyboard-workspace.jpg", alt: "iPad Air floating magnetically above crisp white Magic Keyboard with trackpad on obsidian studio stage", fit: "cover" },
        tone: "ink",
        layout: "stage",
        metric: { value: "Floating", label: "Cantilever Design" },
        pills: ["14-Key Function Row", "Precision Glass Trackpad", "Pass-Through Charging"],
      },
      {
        id: "camera",
        label: "Camera & Audio",
        title: "Landscape 12MP Ultra Wide camera with Center Stage.",
        copy: "The front camera is now situated along the landscape edge, keeping you centered naturally during video conferences and FaceTime calls. Center Stage uses machine learning to automatically pan and zoom, keeping you and others in the frame as you move around your studio or office.",
        image: { src: `${campaign}/ipad-air-space-gray.webp`, alt: "Space Gray iPad Air positioned on modern desk setup" },
        tone: "light",
        layout: "split",
        metric: { value: "12MP Ultra Wide", label: "Landscape Orientation" },
        pills: ["Center Stage Framing", "Studio Quality Mics", "Landscape Stereo Speakers"],
      },
      {
        id: "materials",
        label: "Materials",
        title: "Anodized aluminum in four expressive finishes.",
        copy: "Precision-machined from 100 percent recycled aluminum enclosures, iPad Air pairs structural rigidity with a featherlight profile weighing around one pound. Explore fresh colorways including Blue, Purple, Starlight, and Space Gray — each detailed with fine acoustic speaker grilles and integrated Touch ID power buttons.",
        image: { src: "/products/ipad-redesign/lineup-ipad-air.webp", alt: "iPad Air anodized aluminum color finishes arrayed cleanly" },
        tone: "light",
        layout: "stage",
        metric: { value: "100%", label: "Recycled Aluminum Enclosure" },
        pills: ["Blue", "Purple", "Starlight", "Space Gray", "Touch ID Power Button"],
      },
    ],
    finalImage: { src: `${campaign}/ipad-air-colors.webp`, alt: "iPad Air in Blue, Purple, Starlight, and Space Gray" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "The versatile powerhouse built for modern creators.",
      intro: "iPad Air brings together expansive Liquid Retina displays, pro-grade Apple Silicon, full desktop-class accessory support, and all-day battery life for students, designers, and entrepreneurs in Ghana.",
      items: [
        {
          category: "PORTABLE CANVAS",
          heading: "Two sizes. Endless creative versatility.",
          description: "The 11-inch model offers featherweight portability for reading and travel, while the 13-inch model provides 30 percent more room for split-view multitasking, full-score musical arrangements, and expansive digital illustration.",
        },
        {
          category: "APPLE SILICON & AI",
          heading: "Blazing CPU speed with 16-core Neural Engine.",
          description: "Process intensive photo retouching in Adobe Lightroom, compose complex multitrack audio in Logic Pro, and execute on-device AI operations with remarkable efficiency and up to 10 hours of uninterrupted battery performance.",
        },
        {
          category: "PRO ACCESSORY ECOSYSTEM",
          heading: "Seamless Apple Pencil Pro and Magic Keyboard pairing.",
          description: "Magnetically snap Apple Pencil Pro to charge instantly while enjoying squeeze sensors and haptic feedback. Attach the Magic Keyboard for an authentic laptop experience with dedicated shortcut keys and precision trackpad.",
        },
        {
          category: "ACCRA FULFILLMENT & TRUST",
          heading: "Same-day delivery and authentic Apple warranty.",
          description: "Every iPad Air purchased through Buy & Sell GH includes authentic Apple international warranty coverage, free in-person collection at Dome Pillar 2, Accra, or rapid doorstep dispatch with secure Mobile Money payment confirmation.",
        },
      ],
    },
  },
  "ipad-pro": {
    slug: "ipad-pro",
    name: "iPad Pro",
    eyebrow: "Thinpossible",
    tagline: "Outrageously thin. Unbelievably powerful.",
    buyPath: "/shop/buy-ipad/ipad-pro",
    hero: { src: ipadPro11M4Catalogue, alt: "iPad Pro Ultra Retina XDR Tandem OLED display on white background" },
    heroTone: "light",
    highlights: [
      { label: "Thinness", title: "5.1 mm. The thinnest Apple product ever made.", image: { src: "/products/colors/ipad-pro/space-black-13-m5.jpg", alt: "iPad Pro Space Black ultra-thin 5.1mm profile" }, tone: "light" },
      { label: "Tandem OLED", title: "Ultra Retina XDR display with groundbreaking precision.", image: { src: `${campaign}/ipad-pro-13.webp`, alt: "iPad Pro Ultra Retina XDR Tandem OLED display" }, tone: "ink" },
      { label: "M4 Silicon", title: "Next-generation Apple M4 chip with 3nm architecture.", image: { src: "/products/colors/ipad-pro/silver-13-m5.jpg", alt: "iPad Pro Silver M4 compute engine" }, tone: "light" },
      { label: "Apple Pencil Pro", title: "Barrel roll, haptic feedback, and squeeze gestures.", image: { src: "/products/ipad-redesign/essentials-apple-pencil.webp", alt: "Apple Pencil Pro precision creative stylus for iPad Pro" }, tone: "blue" },
      { label: "Magic Keyboard", title: "Sleek aluminum palm rest with function keys and trackpad.", image: { src: "/products/colors/accessories/magic-keyboard-ipad-black-angled.jpg", alt: "iPad Pro Space Black Magic Keyboard with aluminum palm rest and Tandem OLED display" }, tone: "light" },
    ],
    chapters: [
      {
        id: "design",
        label: "Impossibly Thin",
        title: "5.1 mm. The thinnest Apple product ever created.",
        copy: "iPad Pro redefines what is possible with an impossibly thin and lightweight design — just 5.1 mm thin for the 13-inch model and 5.3 mm for the 11-inch model. Precision-machined from 100 percent recycled aluminum, it delivers outstanding structural rigidity and durability for professional studio work on the go.",
        image: { src: "/products/colors/ipad-pro/space-black-11-m4.jpg", alt: "iPad Pro 5.1mm ultra-thin profile in Space Black" },
        tone: "light",
        layout: "stage",
        metric: { value: "5.1 mm", label: "Impossibly Thin Profile" },
        pills: ["100% Recycled Aluminum", "Space Black & Silver", "Featherlight Weight"],
      },
      {
        id: "display",
        label: "Ultra Retina XDR",
        title: "Tandem OLED. The world's most advanced display.",
        copy: "Groundbreaking Tandem OLED technology combines the light of two OLED panels to achieve exceptional full-screen brightness — 1000 nits for SDR and HDR, with a sensational 1600 nits peak HDR. Enjoy sub-millisecond contrast control, true ink-like blacks, and 120Hz ProMotion for unprecedented drawing and grading accuracy.",
        image: { src: `${campaign}/ipad-pro-13.webp`, alt: "iPad Pro Ultra Retina XDR Tandem OLED contrast and dynamic range" },
        tone: "ink",
        layout: "split",
        metric: { value: "1600 nits", label: "Peak HDR Brightness" },
        pills: ["Tandem OLED Technology", "2,000,000:1 Contrast Ratio", "120Hz ProMotion", "Sub-Millisecond Response"],
      },
      {
        id: "silicon",
        label: "Apple M4 Silicon",
        title: "Outrageous performance in an impossible profile.",
        copy: "Built on second-generation 3-nanometer technology, the Apple M4 chip delivers up to 1.5x faster CPU performance than M2, along with a 10-core GPU introducing hardware-accelerated ray tracing and mesh shading to iPad for the first time. The blazing 38 TOPS Neural Engine turns iPad Pro into an unstoppable AI powerhouse.",
        image: { src: "/products/colors/ipad-pro/silver-11-m4.jpg", alt: "iPad Pro Silver M4 architecture and graphics compute" },
        tone: "light",
        layout: "stage",
        metric: { value: "38 TOPS", label: "Neural Engine for AI" },
        pills: ["10-Core CPU", "Hardware Ray Tracing", "Second-Gen 3nm Process", "Apple Intelligence"],
      },
      {
        id: "accessories",
        label: "Pro Accessories",
        title: "Apple Pencil Pro and Magic Keyboard synergy.",
        copy: "Apple Pencil Pro introduces revolutionary creative features: squeeze opens a quick palette of brushes and weights, barrel roll rotates shaped pens with gyro precision, and haptic feedback pulses gently in your hand. The redesigned Magic Keyboard adds an aluminum palm rest, 14-key function row, and responsive haptic glass trackpad.",
        image: { src: "/products/colors/accessories/magic-keyboard-ipad-black-side.jpg", alt: "iPad Pro floating on sleek black aluminum Magic Keyboard" },
        tone: "blue",
        layout: "split",
        metric: { value: "Haptic", label: "Precision Sensory Feedback" },
        pills: ["Barrel Roll Gyroscope", "Squeeze Gesture", "Aluminum Magic Keyboard", "Haptic Glass Trackpad"],
      },
      {
        id: "cameras-audio",
        label: "Camera & Audio",
        title: "Landscape 12MP Center Stage and studio mics.",
        copy: "The front camera is now centered along the landscape edge for natural eye contact on FaceTime and video meetings. On the back, a 12MP camera captures detailed 4K ProRes video, paired with a LiDAR scanner for augmented reality and a new adaptive True Tone flash for shadow-free document scanning.",
        image: { src: `${campaign}/ipad-pro-11.webp`, alt: "iPad Pro landscape camera and four-speaker audio system" },
        tone: "light",
        layout: "stage",
        metric: { value: "12MP", label: "Landscape Center Stage" },
        pills: ["Landscape Video Calling", "LiDAR Scanner", "Adaptive True Tone Flash", "Four Studio Mics"],
      },
      {
        id: "two-sizes",
        label: "11-inch & 13-inch",
        title: "Two sizes. Unrivaled creative power.",
        copy: "The 11-inch iPad Pro provides an exceptionally compact and featherlight creative canvas for sketching on location, while the expansive 13-inch model delivers the ultimate canvas for split-screen multitasking, full-score composition in Logic Pro, and high-end video grading in Final Cut Pro.",
        image: { src: "/products/ipad-redesign/lineup-ipad-pro.webp", alt: "iPad Pro 11-inch and 13-inch models side by side" },
        tone: "blue",
        layout: "split",
        metric: { value: "11\" & 13\"", label: "Ultra Retina XDR Options" },
        pills: ["Thunderbolt / USB 4", "Wi-Fi 6E Connectivity", "Up to 2TB Storage"],
      },
    ],
    finalImage: {
      src: "/products/colors/ipad-pro/space-black-13-m5.jpg",
      alt: "iPad Pro 13-inch in Space Black finish",
    },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "The pinnacle of portable display and computing technology.",
      intro: "iPad Pro brings together the groundbreaking Ultra Retina XDR Tandem OLED display, outrageous M4 performance, revolutionary Apple Pencil Pro capabilities, and an ultra-thin 5.1mm aluminum enclosure.",
      items: [
        {
          category: "DESIGN & THINNESS",
          heading: "The thinnest Apple product ever made.",
          description: "Measuring just 5.1 mm thin, the 13-inch iPad Pro is an astonishing feat of micro-engineering. Constructed from 100 percent recycled aluminum enclosures in Space Black and Silver, it balances extraordinary lightness with robust structural stiffness.",
        },
        {
          category: "TANDEM OLED DISPLAY",
          heading: "Ultra Retina XDR with sub-millisecond response.",
          description: "Two stacked OLED layers achieve 1000 nits sustained full-screen brightness and 1600 nits peak HDR with infinite contrast. Nano-texture glass is available for demanding high-ambient lighting environments in studios and outdoor shoots.",
        },
        {
          category: "M4 SILICON & AI",
          heading: "Desktop-class computing with 38 TOPS Neural Engine.",
          description: "With hardware ray tracing, dynamic caching, and high-bandwidth unified memory, iPad Pro handles real-time 4K rendering in Octane X, complex vector art in Procreate, and local Apple Intelligence models with silent, all-day battery efficiency.",
        },
        {
          category: "ACCRA FULFILLMENT & TRUST",
          heading: "Same-day delivery and authentic Apple warranty.",
          description: "Every iPad Pro comes with full international Apple warranty verification from Buy & Sell GH, with free in-store collection at Dome Pillar 2 or fast doorstep courier delivery throughout Accra with secure payment on confirmation.",
        },
      ],
    },
  },
  ...extendedEditorialStories,
};
