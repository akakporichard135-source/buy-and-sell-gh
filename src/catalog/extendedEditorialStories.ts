import type { EditorialStory } from "./editorialStories";

const HOME_IPHONE_HERO = "/products/learn-more-editorial/iphone/hero-lineup.jpg";
const HOME_MAC_NEO_HERO = "/products/learn-more-editorial/macbook-neo/hero-studio.jpg";
const HOME_HOMEVIEW_HERO = "/products/story/homeview-studio-clean.png";
const HOME_HOMEVIEW_LIFESTYLE = "/products/story/homeview-living-room.jpg";
const HOME_GIFTS_HERO = "/products/story/gifts-collection-hero.jpg";

export const extendedEditorialStories: Record<string, EditorialStory> = {
  // 1. Homepage Priority #1 — iPhone Lineup Learn More (/learn-more/iphone)
  iphone: {
    slug: "iphone",
    name: "iPhone",
    eyebrow: "THE IPHONE LINEUP",
    tagline: "Meet the most capable iPhone lineup ever — available in Accra.",
    introText:
      "From the foldable canvas of iPhone Duo and the pro optics of iPhone 18 Pro to ultra-thin iPhone Air and everyday favorites iPhone 17 and iPhone 16, discover the exact iPhone built for your day.",
    buyPath: "/shop/buy-iphone",
    buyLabel: "Shop iPhone",
    secondaryLabel: "Explore iPhone Hub",
    secondaryPath: "/iphone",
    customRoute: "/learn-more/iphone",
    hero: {
      src: HOME_IPHONE_HERO,
      alt: "Deep burgundy brushed titanium flagship smartphone beside an ultra-thin titanium display model on soft studio mist",
      fit: "cover",
    },
    heroTone: "light",
    highlights: [
      {
        label: "iPhone Duo",
        title: "The largest display of any iPhone. Foldable and posable.",
        image: { src: "/products/colors/iphone-duo/space-black-front.webp", alt: "iPhone Duo unfolded in Space Black", fit: "cover" },
        tone: "light",
      },
      {
        label: "iPhone 18 Pro",
        title: "Variable aperture 48MP Fusion camera and titanium endurance.",
        image: { src: "/products/colors/iphone-18-pro/deep-burgundy-camera.jpg", alt: "iPhone 18 Pro Deep Burgundy triple camera detail", fit: "cover" },
        tone: "ink",
      },
      {
        label: "iPhone Air",
        title: "Impossibly thin profile with pro-grade Apple silicon.",
        image: { src: "/products/colors/iphone-air/sky-blue-hero.webp", alt: "iPhone Air ultra-slim Sky Blue profile", fit: "cover" },
        tone: "blue",
      },
      {
        label: "iPhone 17",
        title: "Even more delightful. ProMotion clarity and Dual Fusion camera.",
        image: { src: "/products/colors/iphone-17/sage-hero.webp", alt: "iPhone 17 everyday flagship in Sage", fit: "cover" },
        tone: "light",
      },
      {
        label: "iPhone 16 & UK Used",
        title: "Verified Brand New and inspected UK Used choices in Ghana.",
        image: { src: "/products/colors/iphone-16/ultramarine-hero.jpg", alt: "iPhone 16 Ultramarine finish", fit: "cover" },
        tone: "sage",
      },
    ],
    chapters: [
      {
        id: "iphone-flagships",
        label: "Flagship Innovation",
        title: "iPhone Duo and iPhone 18 Pro lead the way.",
        copy: "Choose iPhone Duo for a pocketable phone that unfolds into a widescreen multitasking canvas, or step into iPhone 18 Pro for aerospace titanium durability, variable-aperture 48MP Fusion photography, and vapor-chamber sustained performance.",
        image: { src: "/products/learn-more-editorial/iphone/camera-macro.jpg", alt: "Close macro of dark brushed titanium triple-lens camera lenses with sapphire coatings on black", fit: "cover" },
        tone: "ink",
        layout: "stage",
        metric: { value: "48MP Pro", label: "Variable Aperture Fusion" },
        pills: ["iPhone Duo", "iPhone 18 Pro", "A20 Pro Architecture", "Apple Intelligence"],
      },
      {
        id: "iphone-everyday",
        label: "Everyday Brilliance",
        title: "iPhone Air, iPhone 17, and iPhone 16.",
        copy: "Every model across the lineup brings Ceramic Shield toughness, vibrant Super Retina XDR OLED displays, USB-C convenience, and smooth iOS continuity. Whether you prefer featherlight minimalism or maximum value, every unit at Buy & Sell GH is serial-checked before handover.",
        image: { src: "/products/learn-more-editorial/iphone/lifestyle-accra-creator.jpg", alt: "Creative photographer framing a golden-hour skyline shot on a deep burgundy flagship smartphone from a sunlit Accra terrace", fit: "cover", position: "center top" },
        tone: "light",
        layout: "split",
        metric: { value: "All-Day", label: "Dependable Battery Life" },
        pills: ["Super Retina XDR", "Face ID Security", "USB-C Fast Charge", "eSIM & Dual SIM"],
      },
      {
        id: "iphone-ecosystem",
        label: "Significant Others",
        title: "Works seamlessly with Mac, Apple Watch, and AirPods.",
        copy: "With iPhone Mirroring on Mac, Universal Clipboard, instant AirPods switching, and Health syncing on Apple Watch, your iPhone becomes the hub of your entire Apple ecosystem — set up and supported right here in Accra.",
        image: { src: "/products/iphone-redesign/eco-iphone-mac.webp", alt: "iPhone paired seamlessly with Mac" },
        tone: "blue",
        layout: "split",
        pills: ["iPhone Mirroring", "AirDrop Instant Share", "MagSafe Ecosystem", "Find My Protection"],
      },
      {
        id: "iphone-accessories",
        label: "iPhone Essentials",
        title: "MagSafe protection and rapid charging ready on day one.",
        copy: "Pair your new or UK Used iPhone with genuine MagSafe Silicone and Clear Cases, 20W–35W USB-C power adapters, braided charging cables, and screen protection directly from Buy & Sell GH.",
        image: { src: "/products/iphone-redesign/essentials-magsafe-cases-clean.png", alt: "MagSafe cases and iPhone accessories with transparent background" },
        tone: "light",
        layout: "stage",
        pills: ["MagSafe Cases", "Fast USB-C Adapters", "Trade-In Welcome", "Dome Pillar 2 Pickup"],
      },
    ],
    finalImage: {
      src: "/products/learn-more-editorial/iphone/closing-collection.jpg",
      alt: "Four titanium flagship smartphone finishes arranged in clean studio lighting at Buy & Sell GH Accra",
      fit: "cover",
    },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Find your perfect iPhone in Ghana.",
      intro:
        "Compare Brand New sealed releases and inspected UK Used iPhones side by side with transparent Ghana cedi pricing and verified battery health.",
      items: [
        {
          category: "BRAND NEW & UK USED",
          heading: "Two clear ways to shop — never mixed.",
          description:
            "Choose factory-sealed Brand New iPhones with full manufacturer warranty, or browse our dedicated UK Used collection with individually verified battery health and physical grade checks.",
        },
        {
          category: "APPLE INTELLIGENCE & SIRI AI",
          heading: "Private, personal intelligence built into iOS.",
          description:
            "Supported iPhone models accelerate Writing Tools, Clean Up photo editing, Call Context, and smarter Siri assistance with on-device processing and Private Cloud Compute.",
        },
        {
          category: "GHANA NETWORK READY",
          heading: "Unlocked for MTN, Telecel, and AT.",
          description:
            "All Buy & Sell GH iPhones are factory unlocked for Ghanaian carriers and international travel, supporting fast 4G/5G connectivity and modern eSIM switching.",
        },
        {
          category: "TRADE-IN & UPGRADE",
          heading: "Swap your current phone toward an upgrade.",
          description:
            "Bring your existing iPhone to Dome Pillar 2 or submit a Trade-In estimate online to reduce the upfront balance on your next iPhone.",
        },
      ],
    },
  },

  // 2. Homepage Priority #2 — MacBook Neo / Mac Neo (/mac/macbook-neo)
  "macbook-neo": {
    slug: "macbook-neo",
    name: "MacBook Neo",
    eyebrow: "HELLO, NEO",
    tagline: "Amazing Mac. Surprising price. Built for everyday brilliance.",
    introText:
      "Introducing MacBook Neo — a vibrant, durable new way to experience Mac with the power of the A18 Pro chip, a crisp 13-inch Liquid Retina display, Apple Intelligence, and four expressive color-coordinated finishes.",
    buyPath: "/shop/buy-mac/macbook-neo",
    buyLabel: "Buy MacBook Neo",
    secondaryLabel: "Explore all Mac",
    secondaryPath: "/mac",
    hero: {
      src: HOME_MAC_NEO_HERO,
      alt: "MacBook Neo in soft blush-rose anodized aluminum displayed open on clean studio mist",
      fit: "cover",
    },
    heroTone: "light",
    highlights: [
      {
        label: "Four Colors",
        title: "Silver, Blush, Citrus, and Indigo with color-matched keyboards.",
        image: { src: "/products/colors/macbook-neo/citrus-open.webp", alt: "MacBook Neo open in vibrant Citrus finish", fit: "cover" },
        tone: "light",
      },
      {
        label: "A18 Pro Chip",
        title: "The muscle for your hustle — breezy everyday apps and AI.",
        image: { src: "/products/colors/macbook-neo/indigo-open.webp", alt: "MacBook Neo open in deep Indigo finish", fit: "cover" },
        tone: "light",
      },
      {
        label: "Liquid Retina",
        title: "Vibrant 13-inch display, sharp FaceTime camera, and rich speakers.",
        image: { src: "/products/colors/macbook-neo/silver-open.jpg", alt: "MacBook Neo Silver 13-inch Liquid Retina display", fit: "cover" },
        tone: "blue",
      },
      {
        label: "Mac + iPhone",
        title: "Call, text, AirDrop, and copy-paste effortlessly across devices.",
        image: { src: "/products/mac-redesign/eco-mac-iphone.webp", alt: "MacBook Neo working seamlessly with iPhone" },
        tone: "sage",
      },
      {
        label: "Lock Key & Touch ID",
        title: "Instant screen lock or Touch ID fingerprint security built in.",
        image: { src: "/products/learn-more-editorial/macbook-neo/keyboard-touchid-macro.jpg", alt: "Close macro of MacBook Neo blush-silver keyboard deck and Touch ID key", fit: "cover" },
        tone: "light",
      },
    ],
    chapters: [
      {
        id: "neo-colors",
        label: "Love at First Mac",
        title: "Four expressive finishes. One durable aluminum design.",
        copy: "MacBook Neo is the most colorful MacBook lineup ever. Choose from Silver, Blush, Citrus, and Indigo — each paired with a color-coordinated Magic Keyboard and precision Multi-Touch trackpad in a lightweight enclosure built to go from Legon lecture halls to Accra cafes.",
        image: { src: "/products/learn-more-editorial/macbook-neo/campus-accra-workspace.jpg", alt: "Ghanaian designer working on an anodized indigo laptop at a bright oak-and-terrazzo Accra studio desk", fit: "cover", position: "center top" },
        tone: "light",
        layout: "stage",
        metric: { value: "4 Colors", label: "Silver · Blush · Citrus · Indigo" },
        pills: ["Color-Matched Keyboard", "Durable Recycled Aluminum", "Lightweight Portability"],
      },
      {
        id: "neo-performance",
        label: "Performance",
        title: "The muscle for your hustle. Powered by A18 Pro.",
        copy: "From conquering university assignments and managing business spreadsheets to streaming shows and running creative apps, the Apple A18 Pro chip breezes through everyday multitasking and on-device AI tasks with whisper-quiet, cool efficiency and all-day battery life.",
        image: { src: "/products/colors/macbook-neo/indigo-keyboard.webp", alt: "MacBook Neo Indigo keyboard deck and trackpad detail", fit: "cover" },
        tone: "light",
        layout: "split",
        metric: { value: "A18 Pro", label: "Fast, Efficient Apple Silicon" },
        pills: ["Silent Operation", "Fast App Launches", "All-Day Stamina", "Smooth Graphics"],
      },
      {
        id: "neo-ai",
        label: "Apple Intelligence",
        title: "From to-do to ta-da — private intelligence built right in.",
        copy: "Proofread essays and client proposals with Writing Tools, summarize long lecture notes in a click, remove distractions from photos with Clean Up, and create custom Genmoji — all protected by on-device processing and Private Cloud Compute.",
        image: { src: "/products/colors/macbook-neo/blush-open.webp", alt: "MacBook Neo Blush display showcasing bright creative clarity", fit: "cover" },
        tone: "blue",
        layout: "split",
        metric: { value: "On-Device", label: "Built-In Privacy Architecture" },
        pills: ["Writing Tools", "Summarize Notes", "Clean Up", "macOS Ready"],
      },
      {
        id: "neo-continuity",
        label: "Mac + iPhone",
        title: "Better together — and effortless if you are new to Mac.",
        copy: "Answer phone calls and WhatsApp or iMessage replies straight from your Mac, move files instantly with AirDrop, and migrate smoothly from an iPhone or Windows PC using Setup Assistant and Migration Assistant.",
        image: { src: "/products/colors/macbook-neo/citrus-keyboard.webp", alt: "MacBook Neo Citrus color-matched keyboard and finish", fit: "cover" },
        tone: "light",
        layout: "stage",
        pills: ["iPhone Mirroring", "AirDrop & iCloud", "Migration Assistant", "Lock Key or Touch ID"],
      },
    ],
    finalImage: {
      src: "/products/learn-more-editorial/macbook-neo/closing-lineup.jpg",
      alt: "Four slim anodized aluminum laptops in Silver, Blush, Citrus Gold, and Indigo lined up on clean studio mist",
      fit: "cover",
    },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "The welcoming Mac built for students, creators, and everyday work.",
      intro:
        "MacBook Neo brings iconic Apple build quality, macOS reliability, and Apple Intelligence to an accessible price point in Ghana.",
      items: [
        {
          category: "PERFORMANCE & AI",
          heading: "A18 Pro chip built for speed and battery efficiency.",
          description:
            "Breeze through web tabs, Microsoft Office, Google Workspace, creative tools, and Apple Intelligence features with cool, quiet efficiency from morning classes to evening projects.",
        },
        {
          category: "DISPLAY, CAMERA & AUDIO",
          heading: "A feast for the senses.",
          description:
            "A sharp Liquid Retina display brings crisp typography and rich colors to documents, streaming, and photos, paired with a clear FaceTime camera and immersive stereo speakers.",
        },
        {
          category: "PRIVACY & SECURITY",
          heading: "Lock Key or Touch ID protection.",
          description:
            "Stay protected with hardware-verified security, Find My location protection, FileVault encryption, and instant wake/unlock via Lock Key or Touch ID depending on configuration.",
        },
        {
          category: "BUY & SELL GH ACCRA",
          heading: "Ready to order or reserve with local support.",
          description:
            "Configure your MacBook Neo online, request a specific finish through our Accra team, or trade in an older laptop toward your new Mac at Dome Pillar 2.",
        },
      ],
    },
  },

  // 3. Homepage Priority #5 — Apple Home View (/learn-more/apple-home-view)
  "apple-home-view": {
    slug: "apple-home-view",
    name: "Apple HomeView",
    eyebrow: "WELCOME, APPLE HOMEVIEW",
    tagline: "Bring your smart home into view. Simple, connected, and private for all.",
    introText:
      "Apple HomeView keeps your whole household connected, entertained, and effortlessly in control — featuring a crisp 7-inch Liquid Retina display, Siri AI, customizable room faces, hands-free FaceTime, and central smart home control.",
    buyPath: "/shop/buy-home-view",
    buyLabel: "Buy",
    secondaryLabel: "Browse Store",
    secondaryPath: "/store",
    customRoute: "/learn-more/apple-home-view",
    hero: {
      src: HOME_HOMEVIEW_HERO,
      alt: "Apple HomeView smart home display with 7-inch Liquid Retina screen",
      fit: "contain",
    },
    heroTone: "light",
    highlights: [
      {
        label: "Design",
        title: "7-inch Liquid Retina display on a domed aluminum base with adjustable steel hinge.",
        image: { src: "/products/learn-more-editorial/apple-home-view/base-hinge-macro.jpg", alt: "Close studio macro of brushed-silver anodized aluminum tilting hinge and domed metallic base", fit: "cover" },
        tone: "light",
      },
      {
        label: "Morning Kitchen",
        title: "A perfect face for every room — counters, sideboards, and sunlit living spaces.",
        image: { src: "/products/learn-more-editorial/apple-home-view/kitchen-morning.jpg", alt: "Apple HomeView brushed-silver tabletop display on a sunlit modern limestone kitchen island in Accra", fit: "cover" },
        tone: "plum",
      },
      {
        label: "Siri AI",
        title: "Personalized AI assistance that recognizes who is speaking and stays private.",
        image: { src: "/products/airpods-redesign/feature-adaptive.webp", alt: "Apple HomeView with Siri AI and rich audio", fit: "cover" },
        tone: "ink",
      },
      {
        label: "Smart Home Hub",
        title: "Control lights, security cameras, climate, and Apple Home Collection devices.",
        image: { src: "/products/store-redesign/editorial-accessories-collage.webp", alt: "Connected Apple smart home accessories and hub devices" },
        tone: "blue",
      },
      {
        label: "Stay Connected",
        title: "Hands-free FaceTime calls and whole-home Intercom across rooms.",
        image: { src: "/products/ipad-redesign/eco-ipad-iphone.webp", alt: "Apple HomeView connected with iPhone and iPad around the home" },
        tone: "sage",
      },
    ],
    chapters: [
      {
        id: "homeview-design",
        label: "Take a Closer Look",
        title: "Crafted for every table, kitchen counter, and wall.",
        copy: "Apple HomeView pairs a vivid 7-inch Liquid Retina display and Apple-engineered room-filling audio with a sculptural domed aluminum base. Its precision stainless steel hinge tilts smoothly to the ideal viewing angle, or mounts flush to the wall for clean living-room integration.",
        image: { src: "/products/learn-more-editorial/apple-home-view/kitchen-morning.jpg", alt: "Apple HomeView on a sunlit limestone kitchen island with warm walnut cabinetry", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "7-inch", label: "Liquid Retina Display" },
        pills: ["Domed Aluminum Base", "Adjustable Steel Hinge", "Wall-Mount Ready", "Apple-Engineered Audio"],
      },
      {
        id: "homeview-siri",
        label: "Siri AI at Home",
        title: "Personal help for everyone in the household.",
        copy: "Powered by Apple Intelligence, Siri AI recognizes individual household members to surface the right calendar schedule, reminders, timers, recipes, and music — while keeping personal messages and private data completely separate for every person.",
        image: { src: "/products/airpods-redesign/feature-clarity.webp", alt: "Apple HomeView natural voice clarity and personalized Siri AI", fit: "cover" },
        tone: "ink",
        layout: "split",
        metric: { value: "Multi-User", label: "Private Household Profiles" },
        pills: ["Siri AI Built In", "Private Cloud Compute", "Personalized Dashboards", "Hands-Free Control"],
      },
      {
        id: "homeview-smarthome",
        label: "Smart Home Hub",
        title: "Everything connected and under one roof.",
        copy: "Monitor live indoor and outdoor security camera feeds, dim living-room lights, lock doors at bedtime, and manage climate sensors from one glanceable dashboard. Built natively for the Apple Home app, Matter accessories, and the Apple Home Collection.",
        image: { src: HOME_HOMEVIEW_LIFESTYLE, alt: "Apple HomeView controlling smart lighting and home scenes from a sunlit living room console", fit: "cover" },
        tone: "blue",
        layout: "split",
        metric: { value: "1 Hub", label: "Lights · Security · Climate" },
        pills: ["Apple Home App", "Matter & Thread", "Automated Scenes", "Live Camera Feeds"],
      },
      {
        id: "homeview-together",
        label: "Precision Articulation",
        title: "Machined aluminum that tilts effortlessly to meet your gaze.",
        copy: "Built around a precision-milled brushed silver hinge and weighted hemispherical acoustic dome, HomeView adjusts cleanly from morning kitchen calls to living-room Apple Music sessions with crisp room-filling clarity.",
        image: { src: "/products/learn-more-editorial/apple-home-view/base-hinge-macro.jpg", alt: "Industrial studio macro of Apple HomeView brushed aluminum dome base and cylindrical hinge", fit: "cover" },
        tone: "light",
        layout: "split",
        pills: ["Hands-Free FaceTime", "Whole-Home Intercom", "Apple Music & Podcasts", "Customizable Faces"],
      },
    ],
    finalImage: {
      src: HOME_HOMEVIEW_HERO,
      alt: "Apple HomeView smart home display on domed aluminum base",
    },
    information: {
      eyebrow: "QUESTIONS? ANSWERS.",
      title: "Your home, brilliantly connected and strictly private.",
      intro:
        "Apple HomeView brings together Apple Intelligence, smart-home automation, and high-fidelity audio in a display engineered around household privacy.",
      items: [
        {
          category: "DISPLAY & ACOUSTICS",
          heading: "7-inch Liquid Retina with Apple-engineered sound.",
          description:
            "Sharp, adaptive brightness adjusts cleanly from sunny Accra living rooms to dim bedside tables, backed by custom acoustic engineering for rich vocals and bass.",
        },
        {
          category: "HOUSEHOLD PRIVACY",
          heading: "Your data is private property.",
          description:
            "Home data is encrypted end to end so Apple cannot read it, and multi-user recognition ensures each family member's personal content remains separated.",
        },
        {
          category: "SMART ACCESSORY SUPPORT",
          heading: "Works with Apple Home & Matter.",
          description:
            "Seamlessly controls compatible smart bulbs, security cameras, door locks, plugs, and thermostats across your home network.",
        },
        {
          category: "AVAILABILITY IN GHANA",
          heading: "Reserve directly with Buy & Sell GH.",
          description:
            "Submit a fast reservation or pre-order request with our Dome Pillar 2 team to receive confirmed Ghana cedi pricing, arrival timeline, and setup guidance.",
        },
      ],
    },
  },

  // 4. Homepage Priority #6 — Gifts They'll Love (/learn-more/gifts-they-will-love & /gifts)
  "gifts-they-will-love": {
    slug: "gifts-they-will-love",
    name: "Gifts They'll Love",
    eyebrow: "BUY & SELL GH GIFT GUIDE",
    tagline: "Find their perfect match — curated Apple gifts ready across Ghana.",
    introText:
      "Celebrate milestones, holidays, graduations, and birthdays with verified original Apple devices, colorful MagSafe accessories, and instant Buy & Sell GH Gift Cards — ready for same-day pickup in Accra or nationwide delivery.",
    buyPath: "/store",
    buyLabel: "Shop Gifts",
    secondaryLabel: "Explore Gift Cards",
    secondaryPath: "/gift-cards",
    customRoute: "/learn-more/gifts-they-will-love",
    hero: {
      src: HOME_GIFTS_HERO,
      alt: "Curated Apple gift guide featuring iPad, MacBook, iPhone 18 Pro, AirPods, and Apple Watch tied with gold satin ribbon",
      fit: "cover",
    },
    heroTone: "light",
    highlights: [
      {
        label: "Flagship Gifts",
        title: "iPhone 18 Pro and iPhone Duo — unforgettable centerpiece upgrades.",
        image: { src: "/products/store-redesign/latest-iphone-18-pro-blush.webp", alt: "iPhone 18 Pro flagship gift idea" },
        tone: "light",
      },
      {
        label: "Everyday Audio",
        title: "AirPods Pro 3 and Apple Watch — effortless gifts they will use every single day.",
        image: { src: "/products/learn-more-editorial/gifts-they-will-love/audio-wearable-gift.jpg", alt: "Minimalist white wireless earbuds case and jet-black smartwatch paired with a champagne-gold satin ribbon on dark slate", fit: "cover" },
        tone: "ink",
      },
      {
        label: "Wellness & Style",
        title: "Apple Watch Series 12 and SE 3 paired with colorful bands.",
        image: { src: "/products/store-redesign/latest-watch-series-12-sky.webp", alt: "Apple Watch gift idea" },
        tone: "blue",
      },
      {
        label: "Creative Power",
        title: "iPad Air, MacBook Neo, and MacBook Air for students and professionals.",
        image: { src: "/products/store-redesign/latest-macbook-air-sage.webp", alt: "MacBook Air gift idea" },
        tone: "sage",
      },
      {
        label: "Colorful Finds",
        title: "MagSafe cases, Apple Pencil Pro, watch bands, and Buy & Sell GH Gift Cards.",
        image: { src: "/products/learn-more-editorial/watch-s12/bands-flatlay.jpg", alt: "Curated woven, leather, and metallic Apple Watch straps on pale limestone", fit: "cover" },
        tone: "light",
      },
    ],
    chapters: [
      {
        id: "gifts-signature",
        label: "Signature Picks",
        title: "Big surprises for the people who mean the most.",
        copy: "Make their year with a factory-sealed iPhone, MacBook Air, iPad Air, or Apple Watch Series 12. Every gift purchase from Buy & Sell GH comes verified, authentic, and ready to unwrap with zero guesswork.",
        image: { src: "/products/store-redesign/editorial-featured-red.webp", alt: "Featured Apple gift devices" },
        tone: "light",
        layout: "stage",
        metric: { value: "Same-Day", label: "Accra Pickup & Dispatch" },
        pills: ["iPhone Lineup", "MacBook Neo & Air", "iPad Air", "Apple Watch Series 12"],
      },
      {
        id: "gifts-colorful",
        label: "Audio & Wearables",
        title: "Thoughtful everyday companions wrapped in understated luxury.",
        copy: "From AirPods Pro 3 and Apple Watch Series 12 to woven bands, MagSafe cases, and fast USB-C adapters, discover verified original gifts that elevate the Apple devices they already love.",
        image: { src: "/products/learn-more-editorial/gifts-they-will-love/audio-wearable-gift.jpg", alt: "Satin-white wireless earbuds case and jet-black smartwatch accented with champagne-gold ribbon on obsidian slate", fit: "cover" },
        tone: "ink",
        layout: "split",
        pills: ["AirPods Pro 3", "Apple Watch Series 12", "MagSafe Cases", "Fast USB-C Chargers"],
      },
      {
        id: "gifts-cards",
        label: "Always the Right Choice",
        title: "Let them choose their exact color and storage with Gift Cards.",
        copy: "Not sure which finish or capacity they prefer? Send a Buy & Sell GH Gift Card or enquire about supported gift cards with our Accra specialists so they can pick their dream Apple device whenever they are ready.",
        image: { src: "/products/store-redesign/help-gift-cards.webp", alt: "Gift cards from Buy & Sell GH" },
        tone: "light",
        layout: "split",
        metric: { value: "100%", label: "Flexible Choice" },
        pills: ["Instant Gifting", "Zero Size Guesswork", "Redeemable In-Store", "WhatsApp Assistance"],
      },
    ],
    finalImage: {
      src: "/products/store-redesign/editorial-all-accessories-mint.webp",
      alt: "Curated Apple devices and colorful gift accessories at Buy & Sell GH",
    },
    information: {
      eyebrow: "GIFTING MADE SIMPLE",
      title: "Seamless gifting across Accra and Ghana.",
      intro:
        "Whether shopping in person at Dome Pillar 2 or ordering from abroad for loved ones in Ghana, our team makes gift delivery effortless.",
      items: [
        {
          category: "CURATED BY CATEGORY",
          heading: "Shop by iPhone, Mac, iPad, Watch, or Audio.",
          description:
            "Explore dedicated category hubs with transparent Ghana cedi pricing, storage options, and real color photography so you pick the right match fast.",
        },
        {
          category: "BRAND NEW & UK USED",
          heading: "Options for every gifting budget.",
          description:
            "Choose factory-sealed Brand New gifts or high-grade inspected UK Used devices with clearly disclosed battery health and warranty support.",
        },
        {
          category: "FAST LOCAL DELIVERY",
          heading: "Same-day Accra dispatch & nationwide courier.",
          description:
            "Coordinate delivery straight to your recipient in Accra, Kumasi, Takoradi, or beyond, or collect personally at our Dome Pillar 2 showroom.",
        },
        {
          category: "GUIDED GIFT HELP",
          heading: "Need help choosing? Ask our specialists.",
          description:
            "Message our team on WhatsApp with your recipient's needs and budget for an instant, honest recommendation.",
        },
      ],
    },
  },

  // 5. Website-Wide — AirPods Max 2 (/airpods/airpods-max-2)
  "airpods-max-2": {
    slug: "airpods-max-2",
    name: "AirPods Max 2",
    eyebrow: "OVER-EAR SYMPHONY",
    tagline: "High-fidelity sound. Transformed by the H2 chip.",
    introText:
      "AirPods Max 2 elevate over-ear listening with up to 1.5x more Active Noise Cancellation, Adaptive Audio, Live Translation powered by Apple Intelligence, lossless USB-C audio, and up to 20 hours of encore-ready power.",
    buyPath: "/shop/buy-airpods/airpods-max-2",
    buyLabel: "Buy AirPods Max 2",
    secondaryLabel: "Explore all AirPods",
    secondaryPath: "/airpods",
    hero: {
      src: "/products/airpods-redesign/hero-airpods-max-2.webp",
      alt: "AirPods Max 2 over-ear headphones in anodized aluminum",
      fit: "contain",
    },
    heroTone: "light",
    highlights: [
      {
        label: "H2 Chip",
        title: "Custom driver and new high-dynamic-range amplifier reveal every nuance.",
        image: { src: "/products/airpods-redesign/compare-airpods-max-2.webp", alt: "AirPods Max 2 acoustic profile" },
        tone: "light",
      },
      {
        label: "1.5x ANC",
        title: "Up to 1.5x more Active Noise Cancellation with Adaptive Audio.",
        image: { src: "/products/airpods-redesign/feature-anc.webp", alt: "AirPods Max 2 noise cancellation" },
        tone: "ink",
      },
      {
        label: "Spatial Audio",
        title: "Personalized Spatial Audio with dynamic head tracking for cinema immersion.",
        image: { src: "/products/airpods-redesign/feature-spatial.webp", alt: "AirPods Max 2 Spatial Audio" },
        tone: "plum",
      },
      {
        label: "20-Hour Battery",
        title: "Up to 20 hours of listening with ANC and Spatial Audio plus USB-C charging.",
        image: { src: "/products/airpods-redesign/promo-audio-assurance.webp", alt: "AirPods Max 2 battery and USB-C" },
        tone: "light",
      },
    ],
    chapters: [
      {
        id: "max2-sound",
        label: "Acoustic Engineering",
        title: "Superior sound down to a science.",
        copy: "Transformed by the Apple H2 chip, AirPods Max 2 pair an Apple-designed dynamic driver with a high-dynamic-range amplifier to deliver ultra-low distortion across the entire audible range — from deep, tight bass to shimmering studio vocals.",
        image: { src: "/products/colors/airpods-max/midnight-studio.png", alt: "AirPods Max 2 precision anodized Midnight aluminum ear cups" },
        tone: "light",
        layout: "stage",
        metric: { value: "Apple H2", label: "Studio-Grade Computational Audio" },
        pills: ["Lossless USB-C Audio", "Adaptive EQ", "Personalized Spatial Audio"],
      },
      {
        id: "max2-anc",
        label: "Noise Control",
        title: "Unmake some noise. Up to 1.5x stronger ANC.",
        copy: "Block out cabin engines, open-office chatter, and city traffic with up to 1.5x more Active Noise Cancellation. Adaptive Audio automatically balances noise control and Transparency as your surroundings change, while Live Translation helps bridge conversations across languages.",
        image: { src: "/products/colors/airpods-max/purple-studio.png", alt: "AirPods Max 2 in Purple with breathable mesh canopy" },
        tone: "ink",
        layout: "split",
        metric: { value: "1.5× ANC", label: "Next-Gen Noise Control" },
        pills: ["Adaptive Audio", "Transparency Mode", "Live Translation"],
      },
      {
        id: "max2-comfort",
        label: "Craft & Endurance",
        title: "Breathable knit canopy. Up to 20 hours of endurance.",
        copy: "Designed from a breathable knit mesh canopy and acoustically engineered memory foam ear cushions that form a soft, zero-fatigue seal. Enjoy up to 20 hours of listening or movie watching on a single USB-C charge.",
        image: { src: "/products/colors/airpods-max/orange-studio.png", alt: "AirPods Max 2 in Orange showcasing memory foam cushions and anodized aluminum" },
        tone: "blue",
        layout: "split",
        metric: { value: "20 Hours", label: "ANC + Spatial Playback" },
        pills: ["Memory Foam Seal", "Digital Crown Control", "USB-C Fast Charge"],
      },
    ],
    finalImage: { src: "/products/colors/airpods-max/starlight-studio.png", alt: "AirPods Max 2 over-ear headphones in Starlight" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Over-ear mastery built for creators, travelers, and audiophiles.",
      intro:
        "AirPods Max 2 bring studio clarity, H2 computational audio, and unmistakable anodized aluminum craftsmanship to Buy & Sell GH.",
      items: [
        {
          category: "AUDIO & SILICON",
          heading: "H2 chip + Lossless USB-C support.",
          description: "Experience ultra-low-latency wired listening over USB-C alongside wireless Personalized Spatial Audio.",
        },
        {
          category: "NOISE CONTROL",
          heading: "1.5x ANC, Adaptive Audio & Transparency.",
          description: "Switch seamlessly between deep silence and natural ambient awareness with a press of the noise control button.",
        },
        {
          category: "BATTERY & CHARGING",
          heading: "Up to 20 hours per charge.",
          description: "Quick 5-minute USB-C top-up adds around 1.5 hours of listening when you are rushing out the door.",
        },
        {
          category: "ACCRA AVAILABILITY",
          heading: "Verified authentic with Dome Pillar 2 pickup.",
          description: "Guaranteed genuine Apple serial verification and local support across Accra and Ghana.",
        },
      ],
    },
  },

  // 6. Website-Wide — Apple Watch SE 3 (/watch/apple-watch-se-3)
  "apple-watch-se-3": {
    slug: "apple-watch-se-3",
    name: "Apple Watch SE 3",
    eyebrow: "ESSENTIAL PERFORMANCE",
    tagline: "All the essentials. Light on price. Ready for every day.",
    introText:
      "Apple Watch SE 3 delivers fast Apple silicon responsiveness, comprehensive workout and sleep tracking, Crash Detection, water resistance, and seamless iPhone notifications in a featherlight aluminum case.",
    buyPath: "/shop/buy-watch/apple-watch-se-3",
    buyLabel: "Buy Apple Watch SE 3",
    secondaryLabel: "Explore all Apple Watch",
    secondaryPath: "/watch",
    hero: {
      src: "/products/colors/watch-se/starlight-se3-hero.jpg",
      alt: "Apple Watch SE 3 in Starlight aluminum with braided loop shown in multi-angle studio detail",
      fit: "contain",
    },
    heroTone: "light",
    highlights: [
      {
        label: "Everyday Value",
        title: "Essential Apple Watch features at an accessible price.",
        image: { src: "/products/colors/watch-se/midnight-se3-hero.jpg", alt: "Apple Watch SE 3 Midnight multi-angle studio display", fit: "cover" },
        tone: "light",
      },
      {
        label: "Fitness Partner",
        title: "Activity Rings, custom workouts, and 50m swimproof design.",
        image: { src: "/products/watch-redesign/eco-watch-fitness.webp", alt: "Apple Watch SE 3 fitness tracking" },
        tone: "sage",
      },
      {
        label: "Safety Built In",
        title: "Crash Detection, Fall Detection, and Emergency SOS peace of mind.",
        image: { src: "/products/watch-redesign/eco-watch-iphone.webp", alt: "Apple Watch SE 3 connected with iPhone" },
        tone: "ink",
      },
      {
        label: "Personal Style",
        title: "Swap effortlessly between Sport Loops, Solo Loops, and woven bands.",
        image: { src: "/products/colors/watch-bands/sport-loop-navy.jpg", alt: "Breathable Navy Sport Loop for Apple Watch SE 3" },
        tone: "blue",
      },
    ],
    chapters: [
      {
        id: "se3-fitness",
        label: "Fitness & Wellness",
        title: "Move, track, and stay motivated from sunrise to night.",
        copy: "Close your Move, Exercise, and Stand rings daily, log running, cycling, HIIT, and swimming workouts up to 50 meters deep, and monitor heart rate alerts and sleep stages right from your wrist.",
        image: { src: "/products/colors/watch-se/midnight-se3-hero.jpg", alt: "Apple Watch SE 3 Midnight workout and vitals display", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "50m", label: "Swimproof Water Resistance" },
        pills: ["Activity Rings", "Heart Rate Alerts", "Sleep Stages", "Workout Metrics"],
      },
      {
        id: "se3-connected",
        label: "Connected & Safe",
        title: "Calls, WhatsApp alerts, and safety features on your wrist.",
        copy: "Answer calls, check messages, control Apple Music, and rely on Fall Detection and Crash Detection whether commuting across Accra or setting up Apple Watch For Your Kids.",
        image: { src: "/products/watch-redesign/eco-watch-iphone.webp", alt: "Apple Watch SE 3 paired with iPhone" },
        tone: "ink",
        layout: "split",
        pills: ["Crash Detection", "Fall Detection", "Emergency SOS", "Family Setup Ready"],
      },
    ],
    finalImage: { src: "/products/watch-redesign/lineup-watch-se-3.webp", alt: "Apple Watch SE 3 aluminum smartwatch" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "The smart entry into the Apple Watch experience.",
      intro: "Apple Watch SE 3 packs everyday speed, safety, and fitness essentials into a light, comfortable aluminum case.",
      items: [
        {
          category: "FITNESS & HEALTH",
          heading: "Heart rate, sleep stages, and 50m swimproof tracking.",
          description: "Track dozens of workouts, receive high/low heart rate notifications, and review nightly sleep insights.",
        },
        {
          category: "SAFETY",
          heading: "Crash Detection and Fall Detection.",
          description: "Automatically alerts emergency contacts and shares your location if a severe impact is detected.",
        },
        {
          category: "BAND COMPATIBILITY",
          heading: "Fits standard Apple Watch straps.",
          description: "Personalize your look in seconds with breathable Sport Loops, Sport Bands, and dress straps.",
        },
        {
          category: "BUY & SELL GH",
          heading: "Verified authentic with local pickup & delivery.",
          description: "Shop Brand New and verified UK Used Apple Watch models with transparent Ghana cedi pricing.",
        },
      ],
    },
  },

  // 7. Website-Wide — iPad (A16) (/ipad/ipad-a16)
  "ipad-a16": {
    slug: "ipad-a16",
    name: "iPad",
    eyebrow: "A16 CHIP · DOUBLE STARTING STORAGE",
    tagline: "Lovable. Drawable. Magical. Now supercharged by A16.",
    introText:
      "The all-screen 11-inch Liquid Retina iPad now features the fast A16 chip and double the starting storage — ready for notes, streaming, sketching, and everyday productivity in four vibrant finishes.",
    buyPath: "/shop/buy-ipad/ipad-a16",
    buyLabel: "Buy iPad",
    secondaryLabel: "Explore all iPad",
    secondaryPath: "/ipad",
    hero: {
      src: "/products/colors/ipad-standard/blue-a16.jpg",
      alt: "iPad with A16 chip in vibrant Blue finish",
      fit: "contain",
    },
    heroTone: "light",
    highlights: [
      {
        label: "A16 Chip",
        title: "Snappy performance for study, streaming, editing, and multitasking.",
        image: { src: "/products/colors/ipad-standard/yellow-a16.jpg", alt: "iPad A16 Liquid Retina display in Yellow" },
        tone: "light",
      },
      {
        label: "Apple Pencil",
        title: "Jot lecture notes, mark up PDFs, and sketch naturally.",
        image: { src: "/products/ipad-redesign/essentials-apple-pencil.webp", alt: "Apple Pencil for iPad" },
        tone: "blue",
      },
      {
        label: "Magic Keyboard Folio",
        title: "Two-piece versatile typing and adjustable stand for work anywhere.",
        image: { src: "/products/colors/accessories/magic-keyboard-ipad-white-front.jpg", alt: "White Magic Keyboard attached to iPad" },
        tone: "light",
      },
      {
        label: "Ecosystem",
        title: "Syncs seamlessly with iPhone and Mac via iCloud and AirDrop.",
        image: { src: "/products/colors/ipad-standard/pink-side.jpg", alt: "iPad A16 Pink rear aluminum finish and slim edge", fit: "cover" },
        tone: "sage",
      },
    ],
    chapters: [
      {
        id: "ipado-canvas",
        label: "11-Inch Liquid Retina",
        title: "An all-screen canvas built for work, play, and study.",
        copy: "Watch movies, split two apps side by side, annotate study decks, and hop on crisp landscape Center Stage video calls on a bright 11-inch Liquid Retina display with True Tone comfort.",
        image: { src: "/products/colors/ipad-standard/pink-side.jpg", alt: "iPad A16 in Pink showing slim anodized profile and camera", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "A16 Chip", label: "Double Starting Storage" },
        pills: ["11-inch Liquid Retina", "12MP Landscape Center Stage", "USB-C", "Touch ID"],
      },
      {
        id: "ipado-accessories",
        label: "Create & Type",
        title: "Add Apple Pencil and Magic Keyboard Folio whenever you need.",
        copy: "Turn your iPad into a digital notebook with Apple Pencil (USB-C) or snap on the Magic Keyboard Folio with its built-in trackpad and protective back panel for effortless reports and emails.",
        image: { src: "/products/colors/accessories/magic-keyboard-ipad-white-side.jpg", alt: "White iPad Magic Keyboard floating cantilever side view" },
        tone: "blue",
        layout: "split",
        pills: ["Apple Pencil Ready", "Magic Keyboard Folio", "All-Day Battery"],
      },
    ],
    finalImage: { src: "/products/ipad-redesign/lineup-ipad-a16.webp", alt: "iPad A16 in four vibrant colors" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "The everyday iPad built to do it all.",
      intro: "Fast A16 performance, generous starting storage, and colorful aluminum finishes make iPad the ultimate everyday tablet.",
      items: [
        { category: "PERFORMANCE", heading: "A16 chip + double starting storage.", description: "Store more apps, notes, photos, and offline lectures right out of the box with responsive multitasking." },
        { category: "CAMERAS", heading: "Landscape 12MP Center Stage + 12MP Wide rear.", description: "Stay framed naturally on Zoom and FaceTime calls and scan documents sharply in seconds." },
        { category: "ACCESSORIES", heading: "Apple Pencil & Magic Keyboard Folio.", description: "Expand your iPad into a study sketchbook or portable typewriter with genuine accessories." },
        { category: "ACCRA FULFILLMENT", heading: "Verified original at Buy & Sell GH.", description: "Available for Dome Pillar 2 pickup or doorstep delivery across Ghana with local payment options." },
      ],
    },
  },

  // 8. Website-Wide — iPad mini (/ipad/ipad-mini-a17-pro)
  "ipad-mini-a17-pro": {
    slug: "ipad-mini-a17-pro",
    name: "iPad mini",
    eyebrow: "ULTRA-PORTABLE POWER",
    tagline: "The full iPad experience in an ultraportable 8.3-inch design.",
    introText:
      "Built for Apple Intelligence and powered by pro-grade A-series silicon, iPad mini packs an 8.3-inch Liquid Retina display, Apple Pencil Pro support, and blazing Wi-Fi into a one-hand-friendly frame.",
    buyPath: "/shop/buy-ipad/ipad-mini-a17-pro",
    buyLabel: "Buy iPad mini",
    secondaryLabel: "Explore all iPad",
    secondaryPath: "/ipad",
    hero: {
      src: "/products/colors/ipad-mini-a17/starlight-rear.jpg",
      alt: "iPad mini 8.3-inch Starlight aluminum rear and ultra-thin side profile",
      fit: "contain",
    },
    heroTone: "light",
    highlights: [
      {
        label: "8.3-Inch Canvas",
        title: "Fits effortlessly in one hand, a jacket pocket, or a small sling.",
        image: { src: "/products/colors/ipad-mini-a17/purple-studio.jpg", alt: "iPad mini compact Purple finish" },
        tone: "light",
      },
      {
        label: "Apple Pencil Pro",
        title: "Turns iPad mini into a pocketable sketchbook and field notebook.",
        image: { src: "/products/colors/ipad-mini-a17/blue-studio.jpg", alt: "iPad mini in Blue ready for Apple Pencil Pro" },
        tone: "blue",
      },
      {
        label: "Apple Intelligence",
        title: "On-device AI tools for summaries, notes, and image cleanup.",
        image: { src: "/products/ipad-redesign/eco-ipad-iphone.webp", alt: "iPad mini paired with iPhone" },
        tone: "ink",
      },
    ],
    chapters: [
      {
        id: "mini-portability",
        label: "Pocketable Power",
        title: "Mighty performance wherever inspiration strikes.",
        copy: "Weighing under 300 grams, iPad mini delivers crisp P3 wide color visuals, hardware-accelerated ray tracing for gaming, fast USB-C transfers, and Apple Pencil Pro precision for doctors, pilots, students, and creatives on the move.",
        image: { src: "/products/colors/ipad-mini-a17/space-gray-studio.jpg", alt: "iPad mini Space Gray ultra-portable studio view" },
        tone: "light",
        layout: "stage",
        metric: { value: "8.3-inch", label: "Liquid Retina Display" },
        pills: ["Apple Pencil Pro", "Apple Intelligence", "Fast USB-C", "Touch ID"],
      },
      {
        id: "mini-pencil",
        label: "Apple Pencil Pro",
        title: "The ultimate pocket sketchbook and digital notebook.",
        copy: "Snap Apple Pencil Pro magnetically to the side edge of iPad mini to annotate PDFs, sketch layouts on site, or mark up lecture slides with squeeze shortcuts, barrel roll, and subtle haptic feedback.",
        image: { src: "/products/colors/ipad-mini-a17/blue-studio.jpg", alt: "iPad mini Blue configured as a compact creative sketchbook" },
        tone: "blue",
        layout: "split",
        metric: { value: "Under 300g", label: "One-Handed Field Carry" },
        pills: ["Magnetic Charging", "Squeeze Palette", "Low-Latency Ink"],
      },
      {
        id: "mini-connectivity",
        label: "Fast Wireless & USB-C",
        title: "Ready for work anywhere across Ghana.",
        copy: "Transfer large photo libraries quickly over USB-C, stay synced across iPhone and Mac through iCloud and AirDrop, and pick up verified Brand New or UK Used units with full transparency from Buy & Sell GH.",
        image: { src: "/products/colors/ipad-mini-a17/purple-studio.jpg", alt: "iPad mini Purple anodized aluminum finish" },
        tone: "light",
        layout: "split",
        pills: ["USB-C Data & Power", "Touch ID Top Button", "All-Day Battery"],
      },
    ],
    finalImage: { src: "/products/ipad-redesign/lineup-ipad-mini.webp", alt: "iPad mini 8.3-inch display lineup" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Compact size. Unmistakable Apple capability.",
      intro: "iPad mini proves big productivity does not require a big footprint.",
      items: [
        { category: "PORTABILITY", heading: "Under 300g, 8.3-inch Liquid Retina.", description: "Read, annotate, and navigate effortlessly with one hand during commutes and flights." },
        { category: "CREATIVE INPUT", heading: "Supports Apple Pencil Pro.", description: "Magnetically attaches to the side for instant charging, squeeze palettes, and haptic feedback." },
        { category: "PERFORMANCE", heading: "Pro-grade silicon & Apple Intelligence.", description: "Runs demanding games, design apps, and intelligent Writing Tools smoothly." },
        { category: "BUY & SELL GH", heading: "Authentic inventory in Accra.", description: "Backed by serial verification, Dome Pillar 2 pickup, and fast Ghana-wide delivery." },
      ],
    },
  },

  // 9. Website-Wide — iPhone Air (/iphone/iphone-air)
  "iphone-air": {
    slug: "iphone-air",
    name: "iPhone Air",
    eyebrow: "THINNEST IPHONE EVER",
    tagline: "Impossibly thin. Remarkably strong. Pro power inside.",
    introText:
      "iPhone Air reimagines everyday smartphone elegance with an ultra-slim titanium frame, expansive ProMotion OLED display, 48MP Fusion camera system, and Apple Intelligence.",
    buyPath: "/shop/buy-iphone/iphone-air",
    buyLabel: "Buy iPhone Air",
    secondaryLabel: "Explore all iPhone",
    secondaryPath: "/iphone",
    hero: {
      src: "/products/colors/iphone-air/sky-blue-hero.webp",
      alt: "iPhone Air ultra-thin Sky Blue smartphone",
      fit: "contain",
    },
    heroTone: "light",
    highlights: [
      {
        label: "Ultra-Thin Frame",
        title: "Featherlight titanium design that disappears in your pocket.",
        image: { src: "/products/colors/iphone-air/sky-blue-side.webp", alt: "iPhone Air razor-thin side profile in Sky Blue", fit: "cover" },
        tone: "light",
      },
      {
        label: "48MP Fusion",
        title: "Crisp high-resolution photography with 2x optical-quality Telephoto.",
        image: { src: "/products/colors/iphone-air/space-black-side.webp", alt: "iPhone Air Space Black rear camera plateau and thin rail", fit: "cover" },
        tone: "light",
      },
      {
        label: "Ecosystem",
        title: "Instant MagSafe charging and seamless Mac & Watch Continuity.",
        image: { src: "/products/colors/iphone-air/light-gold-hero.webp", alt: "iPhone Air in Light Gold titanium finish", fit: "cover" },
        tone: "blue",
      },
    ],
    chapters: [
      {
        id: "air-thin",
        label: "Engineering Marvel",
        title: "Precision thinness without sacrificing everyday strength.",
        copy: "Crafted with Ceramic Shield protection and a rigid aerospace frame, iPhone Air combines breathtaking slimness with ProMotion fluidity, crisp 48MP photography, and all-day efficiency.",
        image: { src: "/products/colors/iphone-air/cloud-white-side.webp", alt: "iPhone Air Cloud White rear and ultra-thin edge comparison", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "Ultra-Thin", label: "Featherlight Titanium" },
        pills: ["ProMotion OLED", "48MP Fusion Camera", "Apple Intelligence", "MagSafe"],
      },
      {
        id: "air-camera",
        label: "48MP Fusion Optics",
        title: "Two optical focal lengths inside an impossibly slim frame.",
        copy: "Capture razor-sharp 48MP daytime architecture, warm golden-hour portraits, and 2x optical-quality Telephoto frames without adding pocket bulk — paired with a sharp Center Stage front camera for effortless calls.",
        image: { src: "/products/colors/iphone-air/space-black-side.webp", alt: "iPhone Air Space Black rear camera detail and razor-thin titanium rail", fit: "cover" },
        tone: "ink",
        layout: "split",
        metric: { value: "48MP + 2×", label: "Optical-Quality Fusion" },
        pills: ["Night Mode", "4K Dolby Vision", "Center Stage Front Cam"],
      },
      {
        id: "air-finishes",
        label: "Four Signature Finishes",
        title: "Sky Blue, Cloud White, Light Gold, and Space Black.",
        copy: "Every anodized finish catches light cleanly along the contoured ultra-slim edge. Factory unlocked for MTN, Telecel, and AT networks and backed by Buy & Sell GH verification in Accra.",
        image: { src: "/products/colors/iphone-air/light-gold-hero.webp", alt: "iPhone Air Light Gold anodized finish front and rear view", fit: "cover" },
        tone: "blue",
        layout: "split",
        pills: ["Factory Unlocked", "eSIM Ready", "Dome Pillar 2 Pickup"],
      },
    ],
    finalImage: { src: "/products/colors/iphone-air/space-black-hero.webp", alt: "iPhone Air Space Black ultra-thin finish" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Designed to feel weightless in hand.",
      intro: "iPhone Air pairs standout ultra-thin design with dependable flagship speed and camera clarity.",
      items: [
        { category: "DESIGN", heading: "Slim titanium frame + Ceramic Shield.", description: "Built for comfort during long calls, browsing, and travel without bulk." },
        { category: "DISPLAY", heading: "Bright Super Retina XDR with ProMotion.", description: "Smooth scrolling and crisp outdoor legibility under bright Accra sunshine." },
        { category: "CAMERA", heading: "48MP Fusion camera with 2x Telephoto.", description: "Sharp portraits, vivid night scenes, and stabilized 4K Dolby Vision video." },
        { category: "ACCRA SHOPPING", heading: "Factory unlocked & verified.", description: "Ready for MTN, Telecel, and AT with Dome Pillar 2 pickup or nationwide dispatch." },
      ],
    },
  },

  // 10. Website-Wide — iPhone 17 (/iphone/iphone-17)
  "iphone-17": {
    slug: "iphone-17",
    name: "iPhone 17",
    eyebrow: "EVEN MORE DELIGHTFUL",
    tagline: "Super Retina XDR ProMotion, 48MP Dual Fusion, and all-day battery.",
    introText:
      "iPhone 17 brings smooth 120Hz ProMotion clarity, a sharper Center Stage front camera, 48MP Dual Fusion photography, and next-gen Apple silicon to Apple's signature everyday iPhone.",
    buyPath: "/shop/buy-iphone/iphone-17",
    buyLabel: "Buy iPhone 17",
    secondaryLabel: "Explore all iPhone",
    secondaryPath: "/iphone",
    hero: {
      src: "/products/colors/iphone-17/sage-hero.webp",
      alt: "iPhone 17 in Sage showcasing Super Retina XDR display and dual camera",
      fit: "contain",
    },
    heroTone: "light",
    highlights: [
      {
        label: "ProMotion Display",
        title: "Fluid 120Hz Super Retina XDR with Ceramic Shield toughness.",
        image: { src: "/products/colors/iphone-17/mist-blue-hero.webp", alt: "iPhone 17 Mist Blue ProMotion OLED display", fit: "cover" },
        tone: "light",
      },
      {
        label: "Dual Fusion Camera",
        title: "48MP Main and Ultra Wide sensors capture stunning detail day and night.",
        image: { src: "/products/colors/iphone-17/lavender-rear.webp", alt: "iPhone 17 Lavender 48MP Dual Fusion camera array", fit: "cover" },
        tone: "light",
      },
      {
        label: "Fast Charging",
        title: "All-day stamina with MagSafe and rapid USB-C top-ups.",
        image: { src: "/products/colors/iphone-17/white-rear.webp", alt: "iPhone 17 White slim rear and side profile", fit: "cover" },
        tone: "sage",
      },
    ],
    chapters: [
      {
        id: "iphone17-everyday",
        label: "Everyday Flagship",
        title: "Everything you love about iPhone, elevated.",
        copy: "From razor-sharp 48MP everyday photos and Center Stage selfies to silky 120Hz scrolling and built-in Apple Intelligence, iPhone 17 strikes the ideal balance of flagship innovation and everyday value.",
        image: { src: "/products/colors/iphone-17/black-hero.webp", alt: "iPhone 17 Black front and rear editorial view", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "120Hz", label: "ProMotion OLED Display" },
        pills: ["48MP Dual Fusion", "Center Stage Front Cam", "Apple Intelligence", "USB-C + MagSafe"],
      },
      {
        id: "iphone17-cameras",
        label: "48MP Dual Fusion",
        title: "Wide vistas and crisp close-ups in any lighting.",
        copy: "Both the Main and Ultra Wide lenses deliver vivid 48MP detail, rich color accuracy, and clean low-light performance — making iPhone 17 an effortless daily companion for travel, family milestones, and social creation.",
        image: { src: "/products/colors/iphone-17/lavender-rear.webp", alt: "iPhone 17 Lavender 48MP Dual Fusion camera array close-up", fit: "cover" },
        tone: "ink",
        layout: "split",
        metric: { value: "48MP × 2", label: "Dual Fusion Clarity" },
        pills: ["Macro Photography", "2× Optical Telephoto", "Photographic Styles"],
      },
      {
        id: "iphone17-battery",
        label: "All-Day Endurance",
        title: "Fast USB-C and effortless MagSafe power.",
        copy: "Stay powered from morning commutes across Accra to evening streaming with efficient Apple silicon, rapid USB-C top-ups, and snap-on MagSafe wireless charging.",
        image: { src: "/products/colors/iphone-17/mist-blue-hero.webp", alt: "iPhone 17 Mist Blue sleek aluminum chassis", fit: "cover" },
        tone: "blue",
        layout: "split",
        pills: ["All-Day Stamina", "MagSafe Wireless", "Ceramic Shield Front"],
      },
    ],
    finalImage: { src: "/products/colors/iphone-17/lavender-hero.webp", alt: "iPhone 17 everyday flagship in Lavender" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "The sweet spot of the modern iPhone lineup.",
      intro: "iPhone 17 delivers flagship display smoothness, pro-level camera resolution, and dependable battery life.",
      items: [
        { category: "DISPLAY", heading: "Super Retina XDR with 120Hz ProMotion.", description: "Silky animations, sharp HDR playback, and Always-On convenience." },
        { category: "CAMERA", heading: "48MP Dual Fusion + Center Stage.", description: "Capture crisp wide shots, rich macro details, and effortlessly framed group selfies." },
        { category: "INTELLIGENCE", heading: "Built for Apple Intelligence.", description: "Private on-device tools for writing, photo cleanup, and smarter Siri assistance." },
        { category: "GHANA SUPPORT", heading: "Verified authentic at Buy & Sell GH.", description: "Shop Brand New and trade-in eligible configurations with local warranty assistance." },
      ],
    },
  },

  // 11. Website-Wide — iPhone 16 (/iphone/iphone-16)
  "iphone-16": {
    slug: "iphone-16",
    name: "iPhone 16",
    eyebrow: "BUILT FOR APPLE INTELLIGENCE",
    tagline: "A18 power, Camera Control, and vibrant durability.",
    introText:
      "Powered by the Apple A18 chip with dedicated Camera Control, Action button, 48MP Fusion camera, and Ceramic Shield glass, iPhone 16 delivers remarkable capability and value across Accra.",
    buyPath: "/shop/buy-iphone/iphone-16",
    buyLabel: "Buy iPhone 16",
    secondaryLabel: "Explore all iPhone",
    secondaryPath: "/iphone",
    hero: {
      src: "/products/colors/iphone-16/ultramarine-hero.jpg",
      alt: "iPhone 16 in vibrant Ultramarine finish",
      fit: "contain",
    },
    heroTone: "light",
    highlights: [
      {
        label: "A18 Silicon",
        title: "Super-fast performance built for Apple Intelligence and gaming.",
        image: { src: "/products/colors/iphone-16/teal-hero.webp", alt: "iPhone 16 Teal front and back showcase", fit: "cover" },
        tone: "light",
      },
      {
        label: "Camera Control",
        title: "Instant tactile access to zoom, exposure, and Photographic Styles.",
        image: { src: "/products/colors/iphone-16/ultramarine-rear.jpg", alt: "iPhone 16 Ultramarine rear camera and flush Camera Control side button", fit: "cover" },
        tone: "blue",
      },
      {
        label: "All-Day Power",
        title: "Reliable battery stamina with USB-C and faster MagSafe wireless charging.",
        image: { src: "/products/colors/iphone-16/black-rear.webp", alt: "iPhone 16 Black precision matte glass rear and side profile", fit: "cover" },
        tone: "light",
      },
    ],
    chapters: [
      {
        id: "iphone16-value",
        label: "Smart Performance",
        title: "Serious power, Camera Control, and enduring value.",
        copy: "iPhone 16 pairs the efficient A18 chip with a 48MP Fusion camera capable of 2x optical-quality Telephoto zoom, Ultra Wide macro photography, and intuitive tactile Camera Control.",
        image: { src: "/products/colors/iphone-16/pink-hero.webp", alt: "iPhone 16 in vibrant Pink showing edge-to-edge display and dual camera", fit: "cover" },
        tone: "light",
        layout: "stage",
        metric: { value: "A18 Chip", label: "Apple Intelligence Ready" },
        pills: ["Camera Control", "Action Button", "48MP Fusion", "Ceramic Shield"],
      },
      {
        id: "iphone16-control",
        label: "Camera Control",
        title: "Frame, zoom, and adjust exposure with one tactile slide.",
        copy: "The dedicated flush Camera Control lets you launch the camera immediately, snap crisp stills, hold for video, and slide smoothly through zoom and Photographic Styles without hunting on-screen buttons.",
        image: { src: "/products/colors/iphone-16/ultramarine-rear.jpg", alt: "iPhone 16 Ultramarine rear dual camera and Camera Control rail", fit: "cover" },
        tone: "ink",
        layout: "split",
        metric: { value: "1-Press", label: "Tactile Camera Control" },
        pills: ["Instant Capture", "Macro Focus", "Spatial Photos"],
      },
      {
        id: "iphone16-durability",
        label: "Color-Infused Glass",
        title: "Vibrant finishes engineered to endure daily life.",
        copy: "Available in Ultramarine, Teal, Pink, White, and Black across verified Brand New and inspected UK Used listings — complete with Aerospace aluminum, IP68 water resistance, and universal USB-C.",
        image: { src: "/products/colors/iphone-16/teal-hero.webp", alt: "iPhone 16 Teal color-infused back glass and OLED front", fit: "cover" },
        tone: "sage",
        layout: "split",
        pills: ["IP68 Resistant", "Brand New & UK Used", "Factory Unlocked"],
      },
    ],
    finalImage: { src: "/products/colors/iphone-16/white-hero.webp", alt: "iPhone 16 in clean White finish" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Dependable modern iPhone performance.",
      intro: "Available in both Brand New sealed and inspected UK Used conditions at Buy & Sell GH.",
      items: [
        { category: "SILICON", heading: "Apple A18 chip.", description: "Smooth everyday apps, console-grade mobile gaming, and Apple Intelligence support." },
        { category: "CONTROLS", heading: "Camera Control + Action Button.", description: "Launch the camera or custom shortcuts in a single tactile press." },
        { category: "DURABILITY", heading: "Aerospace aluminum & IP68 water resistance.", description: "Built to handle busy days across Ghana with confidence." },
        { category: "PURCHASE OPTIONS", heading: "Brand New or UK Used.", description: "Compare transparent cedi pricing and reserve online for Dome Pillar 2 pickup or delivery." },
      ],
    },
  },

  // 12. Website-Wide — iPhone 16e / 17e (/iphone/iphone-16e)
  "iphone-16e": {
    slug: "iphone-16e",
    name: "iPhone 16e",
    eyebrow: "MODERN ESSENTIALS",
    tagline: "Everything you need in a modern iPhone — at an approachable price.",
    introText:
      "iPhone 16e combines an edge-to-edge Super Retina XDR OLED display, Face ID, USB-C, 48MP 2-in-1 Fusion camera, and Apple Silicon endurance for effortless everyday reliability.",
    buyPath: "/shop/buy-iphone/iphone-16e",
    buyLabel: "Buy iPhone 16e",
    secondaryLabel: "Explore all iPhone",
    secondaryPath: "/iphone",
    hero: {
      src: "/products/colors/iphone-16e/black-studio.jpg",
      alt: "iPhone 16e in matte Black studio view",
      fit: "contain",
    },
    heroTone: "light",
    highlights: [
      {
        label: "OLED Clarity",
        title: "Crisp edge-to-edge Super Retina XDR display with Face ID.",
        image: { src: "/products/colors/iphone-16e/white-studio.jpg", alt: "iPhone 16e in crisp White finish" },
        tone: "light",
      },
      {
        label: "48MP 2-in-1",
        title: "High-resolution 48MP Fusion camera with integrated 2x Telephoto.",
        image: { src: "/products/iphone-redesign/lineup-iphone-16e.webp", alt: "iPhone 16e sleek single-lens 48MP Fusion design" },
        tone: "light",
      },
      {
        label: "Ecosystem Ready",
        title: "Instant AirPods pairing, iCloud backup, and years of iOS updates.",
        image: { src: "/products/iphone-redesign/eco-iphone-airpods.webp", alt: "iPhone paired with AirPods" },
        tone: "sage",
      },
    ],
    chapters: [
      {
        id: "iphone16e-core",
        label: "Built to Last",
        title: "Clean, fast, and built for years of iOS updates.",
        copy: "With a durable Ceramic Shield front, customizable Action button, long battery life, and universal USB-C charging, iPhone 16e brings the modern iPhone experience to a remarkably friendly price point.",
        image: { src: "/products/iphone-redesign/essentials-charging-clean.png", alt: "Fast USB-C and wireless charging accessories for iPhone 16e" },
        tone: "light",
        layout: "stage",
        metric: { value: "48MP", label: "2-in-1 Fusion Camera" },
        pills: ["Super Retina XDR", "Face ID", "Action Button", "USB-C"],
      },
      {
        id: "iphone16e-display",
        label: "Edge-to-Edge OLED",
        title: "Crisp 6.1-inch Super Retina XDR with Face ID security.",
        copy: "Stream movies, read documents, and authenticate apps with a glance on a sharp OLED panel protected by Ceramic Shield glass inside a sleek matte Black or White aluminum chassis.",
        image: { src: "/products/colors/iphone-16e/black-studio.jpg", alt: "iPhone 16e matte Black studio presentation" },
        tone: "ink",
        layout: "split",
        metric: { value: "6.1-inch", label: "Super Retina XDR OLED" },
        pills: ["Face ID", "Ceramic Shield", "Splash & Dust Resistant"],
      },
      {
        id: "iphone16e-ecosystem",
        label: "Apple Ecosystem",
        title: "Instant pairing with AirPods, Watch, and iCloud.",
        copy: "Enjoy seamless AirDrop sharing, Find My protection, factory-unlocked MTN/Telecel/AT compatibility, and local showroom support from Buy & Sell GH at Dome Pillar 2.",
        image: { src: "/products/iphone-redesign/eco-iphone-airpods.webp", alt: "iPhone paired cleanly with AirPods wireless earbuds" },
        tone: "sage",
        layout: "split",
        pills: ["Factory Unlocked", "AirDrop & iCloud", "Accra Warranty Support"],
      },
    ],
    finalImage: { src: "/products/colors/iphone-16e/white-studio.jpg", alt: "iPhone 16e in White modern essentials" },
    information: {
      eyebrow: "EVERYTHING TO KNOW",
      title: "Smart, simple, unmistakably iPhone.",
      intro: "A modern OLED iPhone with long battery endurance, Face ID security, and dependable performance.",
      items: [
        { category: "DISPLAY & DESIGN", heading: "6.1-inch OLED with Ceramic Shield.", description: "Vibrant clarity in an ergonomic, splash-resistant enclosure." },
        { category: "CAMERA", heading: "48MP Fusion with 2x optical-quality zoom.", description: "Two versatile lenses built into one streamlined rear camera." },
        { category: "BATTERY", heading: "Long-lasting all-day endurance.", description: "Engineered with Apple silicon power efficiency for busy work and study days." },
        { category: "ACCRA SHOPPING", heading: "Factory unlocked & warranty backed.", description: "Order online for Dome Pillar 2 collection or doorstep delivery across Ghana." },
      ],
    },
  },
};
