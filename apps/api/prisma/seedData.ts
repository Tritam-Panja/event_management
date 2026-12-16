export interface SeedCategory {
  name: string;
  slug: string;
  description: string;
  showOnHome: boolean;
  homeSortOrder: number;
  sortOrder: number;
  parentSlug?: string;
}

export interface SeedAddon {
  name: string;
  slug: string;
  description: string;
  pricePaise: number;
}

export interface SeedExperience {
  title: string;
  slug: string;
  shortDescription: string;
  description: string;
  basePricePaise: number;
  compareAtPricePaise: number | null;
  badge: 'NONE' | 'HOT_SELLER' | 'EXCLUSIVE';
  durationMinutes: number;
  minLeadHours: number;
  isFeatured: boolean;
  categorySlugs: string[];
  addonNames: string[];
  packages: {
    name: string;
    pricePaise: number;
    inclusions: string[];
  }[];
}

export const TOP_CATEGORIES: SeedCategory[] = [
  {
    name: 'Birthday Decorations',
    slug: 'birthday-decorations',
    description: 'Curated birthday balloon and backdrop setups across Mumbai.',
    showOnHome: true,
    homeSortOrder: 1,
    sortOrder: 1,
  },
  {
    name: 'Anniversary Surprises',
    slug: 'anniversary-surprises',
    description: 'Romantic room and terrace setups for milestone anniversaries.',
    showOnHome: true,
    homeSortOrder: 2,
    sortOrder: 2,
  },
  {
    name: 'Candlelight Dinners',
    slug: 'candlelight-dinners',
    description: 'Private candlelight dining setups at home or partner venues.',
    showOnHome: true,
    homeSortOrder: 3,
    sortOrder: 3,
  },
  {
    name: 'Baby Shower',
    slug: 'baby-shower',
    description: 'Pastel welcome backdrops and balloon garlands for baby showers.',
    showOnHome: true,
    homeSortOrder: 4,
    sortOrder: 4,
  },
  {
    name: 'Proposal Setups',
    slug: 'proposal-setups',
    description: 'Marry Me marquee letters, florals, and fairy light arches.',
    showOnHome: true,
    homeSortOrder: 5,
    sortOrder: 5,
  },
  {
    name: 'Kids Birthday',
    slug: 'kids-birthday',
    description: 'Playful themed balloon arches and cake-table styling for kids.',
    showOnHome: true,
    homeSortOrder: 6,
    sortOrder: 6,
  },
  {
    name: 'Balloon and Room Decor',
    slug: 'balloon-and-room-decor',
    description: 'Ceiling balloons, ribbons, and photo-wall room transformations.',
    showOnHome: true,
    homeSortOrder: 7,
    sortOrder: 7,
  },
  {
    name: 'Festive Decor',
    slug: 'festive-decor',
    description: 'Home and apartment decor for Diwali, Christmas, and New Year.',
    showOnHome: true,
    homeSortOrder: 8,
    sortOrder: 8,
  },
];

export const CHILD_CATEGORIES: SeedCategory[] = [
  {
    name: 'Kids Birthday',
    slug: 'birthday-kids-birthday',
    description: 'Fun birthday themes tailored for children.',
    showOnHome: false,
    homeSortOrder: 0,
    sortOrder: 1,
    parentSlug: 'birthday-decorations',
  },
  {
    name: 'Adult and Romantic',
    slug: 'birthday-adult-and-romantic',
    description: 'Elegant metallic and warm-lit birthday setups for adults.',
    showOnHome: false,
    homeSortOrder: 0,
    sortOrder: 2,
    parentSlug: 'birthday-decorations',
  },
  {
    name: 'Premium',
    slug: 'birthday-premium',
    description: 'Full-room designer backdrops with marquee props.',
    showOnHome: false,
    homeSortOrder: 0,
    sortOrder: 3,
    parentSlug: 'birthday-decorations',
  },
  {
    name: 'Same Day',
    slug: 'birthday-same-day',
    description: 'Quick-turnaround birthday setups available on short notice.',
    showOnHome: false,
    homeSortOrder: 0,
    sortOrder: 4,
    parentSlug: 'birthday-decorations',
  },
  {
    name: 'Simple',
    slug: 'birthday-simple',
    description: 'Minimalist balloon and banner setups for intimate celebrations.',
    showOnHome: false,
    homeSortOrder: 0,
    sortOrder: 5,
    parentSlug: 'birthday-decorations',
  },
];

export const ADDONS: SeedAddon[] = [
  {
    name: 'Cake',
    slug: 'cake',
    description: '1 kg handcrafted celebration cake (chocolate truffle or pineapple).',
    pricePaise: 79900,
  },
  {
    name: 'Flower Bouquet',
    slug: 'flower-bouquet',
    description: 'Fresh 12-stem red & blush rose hand-tied bouquet.',
    pricePaise: 59900,
  },
  {
    name: 'LED Letters',
    slug: 'led-letters',
    description: 'Warm white LED marquee letters spelling LOVE or HBD.',
    pricePaise: 69900,
  },
  {
    name: 'Photographer',
    slug: 'photographer',
    description: '1-hour candid photography session with 30 edited photos.',
    pricePaise: 249900,
  },
  {
    name: 'Balloon Arch',
    slug: 'balloon-arch',
    description: 'Extra 8-foot organic balloon garland in matching palette.',
    pricePaise: 129900,
  },
  {
    name: 'Fairy Lights',
    slug: 'fairy-lights',
    description: '30m warm-white curtain fairy lights for backdrop glow.',
    pricePaise: 49900,
  },
  {
    name: 'Rose Petals',
    slug: 'rose-petals',
    description: 'Fresh rose petal pathway and bed/table scattering.',
    pricePaise: 39900,
  },
  {
    name: 'Personalised Banner',
    slug: 'personalised-banner',
    description: 'Custom printed name and milestone banner.',
    pricePaise: 34900,
  },
];

export const EXPERIENCES: SeedExperience[] = [
  {
    title: 'Rose Gold Sequins Birthday Backdrop',
    slug: 'rose-gold-sequins-birthday-backdrop',
    shortDescription: 'Shimmering rose-gold sequin arch with metallic balloons and neon sign.',
    description:
      'Transform your living room with a 6x6 ft rose-gold sequin shimmer wall, organic metallic balloon garland, warm LED uplighting, and custom Happy Birthday neon signage.',
    basePricePaise: 349900,
    compareAtPricePaise: 429900,
    badge: 'HOT_SELLER',
    durationMinutes: 90,
    minLeadHours: 6,
    isFeatured: true,
    categorySlugs: ['birthday-decorations', 'birthday-adult-and-romantic', 'birthday-premium'],
    addonNames: ['Cake', 'Flower Bouquet', 'LED Letters', 'Photographer'],
    packages: [
      {
        name: 'Standard',
        pricePaise: 349900,
        inclusions: ['6x6 ft sequin backdrop', '120 metallic balloons', 'Happy Birthday neon sign'],
      },
      {
        name: 'Deluxe',
        pricePaise: 499900,
        inclusions: [
          '6x6 ft sequin backdrop',
          '200 organic balloons',
          'Neon sign + 2 cake pedestals',
          'Warm LED floor spots',
        ],
      },
    ],
  },
  {
    title: 'Pastel Balloon & Confetti Room Surprise',
    slug: 'pastel-balloon-confetti-room-surprise',
    shortDescription: 'Ceiling-filled pastel balloons, curling ribbons, and foil letter banner.',
    description:
      'A cheerful room makeover featuring 100 ceiling balloons with satin ribbons, confetti-filled accents, and a custom foil birthday banner.',
    basePricePaise: 199900,
    compareAtPricePaise: 249900,
    badge: 'NONE',
    durationMinutes: 60,
    minLeadHours: 4,
    isFeatured: true,
    categorySlugs: [
      'birthday-decorations',
      'balloon-and-room-decor',
      'birthday-same-day',
      'birthday-simple',
    ],
    addonNames: ['Cake', 'Fairy Lights', 'Personalised Banner'],
    packages: [
      {
        name: 'Essential',
        pricePaise: 199900,
        inclusions: ['80 ceiling balloons', 'Foil Happy Birthday banner', '20 floor balloons'],
      },
      {
        name: 'Plus',
        pricePaise: 279900,
        inclusions: ['140 ceiling & floor balloons', 'Foil banner', '2 number foil balloons'],
      },
    ],
  },
  {
    title: 'Midnight Terrace Candlelight Dinner',
    slug: 'midnight-terrace-candlelight-dinner',
    shortDescription: 'Private fairy-lit canopy table with roses, candles, and acoustic ambience.',
    description:
      'An intimate open-air or balcony candlelight dinner setup featuring a sheer canopy, lantern pathway, rose petals, and table styling for two.',
    basePricePaise: 449900,
    compareAtPricePaise: 549900,
    badge: 'EXCLUSIVE',
    durationMinutes: 120,
    minLeadHours: 8,
    isFeatured: true,
    categorySlugs: ['candlelight-dinners', 'anniversary-surprises'],
    addonNames: ['Flower Bouquet', 'Rose Petals', 'Fairy Lights', 'Photographer'],
    packages: [
      {
        name: 'Classic Two',
        pricePaise: 449900,
        inclusions: ['Canopy drape setup', '24 pillar candles & lanterns', 'Rose petal table runner'],
      },
      {
        name: 'Grand Romance',
        pricePaise: 649900,
        inclusions: [
          'Canopy drape + fairy curtain',
          '40 candles & floral centerpiece',
          'LED LOVE marquee',
          'Polaroid keepsake frame',
        ],
      },
    ],
  },
  {
    title: 'Anniversary Red & Gold Canopy Setup',
    slug: 'anniversary-red-gold-canopy-setup',
    shortDescription: 'Romantic bedroom canopy with fairy lights, heart foils, and rose petals.',
    description:
      'Celebrate your anniversary at home with warm fairy-light drapes, chrome gold & crimson balloons, and a fresh rose-petal trail.',
    basePricePaise: 299900,
    compareAtPricePaise: 369900,
    badge: 'HOT_SELLER',
    durationMinutes: 90,
    minLeadHours: 6,
    isFeatured: true,
    categorySlugs: ['anniversary-surprises', 'balloon-and-room-decor'],
    addonNames: ['Cake', 'Flower Bouquet', 'Rose Petals', 'LED Letters'],
    packages: [
      {
        name: 'Romantic Standard',
        pricePaise: 299900,
        inclusions: ['Fairy light wall curtain', '100 red & gold balloons', 'Happy Anniversary foil'],
      },
      {
        name: 'Luxury Suite',
        pricePaise: 429900,
        inclusions: [
          'Full canopy drape',
          '180 balloons + heart foils',
          'Fresh rose petal pathway',
          '10 hanging photo clips',
        ],
      },
    ],
  },
  {
    title: 'Oh Baby Pastel Cloud Baby Shower',
    slug: 'oh-baby-pastel-cloud-baby-shower',
    shortDescription: 'Soft mint, peach, and cream organic balloon arch with Oh Baby neon.',
    description:
      'Welcome the little one with a custom pastel backdrop, Oh Baby neon sign, cloud cutouts, and styled cake plinths.',
    basePricePaise: 499900,
    compareAtPricePaise: 599900,
    badge: 'HOT_SELLER',
    durationMinutes: 120,
    minLeadHours: 12,
    isFeatured: true,
    categorySlugs: ['baby-shower'],
    addonNames: ['Cake', 'Balloon Arch', 'Photographer', 'Personalised Banner'],
    packages: [
      {
        name: 'Sweet Pastel',
        pricePaise: 499900,
        inclusions: ['Pastel circle arch', 'Oh Baby neon sign', '150 matte pastel balloons'],
      },
      {
        name: 'Grand Celebration',
        pricePaise: 699900,
        inclusions: [
          'Double panel backdrop',
          'Oh Baby neon + 3 plinths',
          '250 organic balloons',
          'Teddy prop accents',
        ],
      },
    ],
  },
  {
    title: 'Marry Me Rooftop Proposal Arch',
    slug: 'marry-me-rooftop-proposal-arch',
    shortDescription: 'Show-stopping Marry Me marquee letters, floral arch, and candle aisle.',
    description:
      'Designed for unforgettable Mumbai proposals—complete with 3-ft illuminated Marry Me letters, floral ring arch, and warm candle walkway.',
    basePricePaise: 799900,
    compareAtPricePaise: 949900,
    badge: 'EXCLUSIVE',
    durationMinutes: 120,
    minLeadHours: 24,
    isFeatured: true,
    categorySlugs: ['proposal-setups', 'candlelight-dinners'],
    addonNames: ['Flower Bouquet', 'Photographer', 'Rose Petals', 'Fairy Lights'],
    packages: [
      {
        name: 'Signature Proposal',
        pricePaise: 799900,
        inclusions: ['Marry Me marquee letters', '6-ft floral arch', '20-candle walkway'],
      },
      {
        name: 'Royal Proposal',
        pricePaise: 1099900,
        inclusions: [
          'Marry Me letters + floral arch',
          '36 candles + red carpet aisle',
          'Cold pyro sparklers (2)',
          'Bouquet included',
        ],
      },
    ],
  },
  {
    title: 'Jungle Safari Kids Birthday Theme',
    slug: 'jungle-safari-kids-birthday-theme',
    shortDescription: 'Sage, mustard, and animal foil balloons with safari backdrop.',
    description:
      'A lively jungle adventure setup for kids featuring safari animal cutouts, leafy balloon garland, and themed cake stand.',
    basePricePaise: 379900,
    compareAtPricePaise: 449900,
    badge: 'HOT_SELLER',
    durationMinutes: 90,
    minLeadHours: 12,
    isFeatured: false,
    categorySlugs: ['kids-birthday', 'birthday-decorations', 'birthday-kids-birthday'],
    addonNames: ['Cake', 'Balloon Arch', 'Photographer', 'Personalised Banner'],
    packages: [
      {
        name: 'Cub Pack',
        pricePaise: 379900,
        inclusions: ['Safari arch backdrop', '5 animal foil balloons', '150 earthy balloons'],
      },
      {
        name: 'King of the Jungle',
        pricePaise: 549900,
        inclusions: [
          'Custom name safari panel',
          '220 balloons + palm leaves',
          '3 animal standees + pedestal',
        ],
      },
    ],
  },
  {
    title: 'Space Explorer Kids Party Backdrop',
    slug: 'space-explorer-kids-party-backdrop',
    shortDescription: 'Midnight blue & silver galaxy arch with astronaut and rocket foils.',
    description:
      'Blast off with a starry galaxy backdrop, astronaut & rocket foil balloons, and metallic silver-blue garland.',
    basePricePaise: 399900,
    compareAtPricePaise: null,
    badge: 'NONE',
    durationMinutes: 90,
    minLeadHours: 12,
    isFeatured: false,
    categorySlugs: ['kids-birthday', 'birthday-kids-birthday'],
    addonNames: ['Cake', 'Balloon Arch', 'Fairy Lights', 'Personalised Banner'],
    packages: [
      {
        name: 'Orbit',
        pricePaise: 399900,
        inclusions: ['Galaxy backdrop', 'Rocket & astronaut foils', '140 metallic balloons'],
      },
      {
        name: 'Supernova',
        pricePaise: 569900,
        inclusions: [
          'Galaxy backdrop + LED stars',
          '220 balloons',
          'Custom astronaut name board',
        ],
      },
    ],
  },
  {
    title: 'Minimalist Monochrome Birthday Corner',
    slug: 'minimalist-monochrome-birthday-corner',
    shortDescription: 'Clean black, white, and chrome silver balloon cluster with custom name.',
    description:
      'A sleek, modern celebration corner ideal for apartments—chrome silver and matte black balloons with a crisp happy birthday backdrop.',
    basePricePaise: 229900,
    compareAtPricePaise: null,
    badge: 'NONE',
    durationMinutes: 60,
    minLeadHours: 4,
    isFeatured: false,
    categorySlugs: ['birthday-decorations', 'birthday-simple', 'birthday-same-day'],
    addonNames: ['Cake', 'LED Letters', 'Personalised Banner'],
    packages: [
      {
        name: 'Minimal',
        pricePaise: 229900,
        inclusions: ['100 chrome & matte balloons', 'Happy Birthday banner', '2 star foils'],
      },
      {
        name: 'Studio',
        pricePaise: 329900,
        inclusions: ['150 balloons', 'Circular ring frame', 'Custom vinyl name'],
      },
    ],
  },
  {
    title: 'Golden Luxe 30th Milestone Setup',
    slug: 'golden-luxe-30th-milestone-setup',
    shortDescription: 'Champagne gold organic arch, number marquees, and champagne-tone drapes.',
    description:
      'Celebrate milestone birthdays in style with champagne drapes, ivory-and-gold balloon cascade, and illuminated milestone numbers.',
    basePricePaise: 469900,
    compareAtPricePaise: 559900,
    badge: 'EXCLUSIVE',
    durationMinutes: 105,
    minLeadHours: 12,
    isFeatured: false,
    categorySlugs: ['birthday-decorations', 'birthday-adult-and-romantic', 'birthday-premium'],
    addonNames: ['Cake', 'Photographer', 'LED Letters', 'Fairy Lights'],
    packages: [
      {
        name: 'Champagne',
        pricePaise: 469900,
        inclusions: ['Ivory & gold arch', '200 balloons', '3-ft milestone number foils'],
      },
      {
        name: 'Luxe Edition',
        pricePaise: 649900,
        inclusions: ['Full drape wall', '280 balloons', 'Neon sign + 2 plinths'],
      },
    ],
  },
  {
    title: 'Balcony Boho Fairy-Light Dinner',
    slug: 'balcony-boho-fairy-light-dinner',
    shortDescription: 'Floor cushions, macrame runner, fairy lights, and lantern glow for two.',
    description:
      'Cozy bohemian dinner styling right on your Mumbai balcony with low pallet seating, woven rugs, pampas accents, and warm lanterns.',
    basePricePaise: 349900,
    compareAtPricePaise: 419900,
    badge: 'HOT_SELLER',
    durationMinutes: 90,
    minLeadHours: 6,
    isFeatured: false,
    categorySlugs: ['candlelight-dinners', 'anniversary-surprises'],
    addonNames: ['Cake', 'Flower Bouquet', 'Fairy Lights', 'Rose Petals'],
    packages: [
      {
        name: 'Cozy Boho',
        pricePaise: 349900,
        inclusions: ['Low table & floor cushions', 'Macrame runner', '16 LED candles & lanterns'],
      },
      {
        name: 'Boho Deluxe',
        pricePaise: 479900,
        inclusions: [
          'Low table + canopy fairy lights',
          'Pampas floral vase',
          'Polaroid string & clips',
        ],
      },
    ],
  },
  {
    title: 'Car Boot Surprise Decoration',
    slug: 'car-boot-surprise-decoration',
    shortDescription: 'Open-trunk fairy lights, polaroid photos, and pastel balloon bouquet.',
    description:
      'A classic Mumbai Marine Drive or Bandra-ready car boot surprise with fairy lights, custom photo string, balloons, and rose petals.',
    basePricePaise: 189900,
    compareAtPricePaise: null,
    badge: 'NONE',
    durationMinutes: 45,
    minLeadHours: 4,
    isFeatured: false,
    categorySlugs: ['balloon-and-room-decor', 'anniversary-surprises', 'birthday-same-day'],
    addonNames: ['Cake', 'Flower Bouquet', 'Fairy Lights', 'Rose Petals'],
    packages: [
      {
        name: 'Trunk Classic',
        pricePaise: 189900,
        inclusions: ['50 trunk balloons', 'Warm fairy lights', 'Foil banner & petals'],
      },
      {
        name: 'Trunk Photo Special',
        pricePaise: 249900,
        inclusions: ['70 balloons', '12 printed photo clips', 'LED LOVE/HBD prop'],
      },
    ],
  },
  {
    title: 'Diwali Marigold & Brass Diya Decor',
    slug: 'diwali-marigold-brass-diya-decor',
    shortDescription: 'Fresh marigold torans, fairy-light balcony drapes, and diya centerpiece.',
    description:
      'Bring festive warmth to your home with fresh marigold garlands, warm curtain lights, brass urli styling, and entryway rangoli framing.',
    basePricePaise: 329900,
    compareAtPricePaise: 399900,
    badge: 'NONE',
    durationMinutes: 90,
    minLeadHours: 12,
    isFeatured: false,
    categorySlugs: ['festive-decor'],
    addonNames: ['Fairy Lights', 'Flower Bouquet', 'Rose Petals'],
    packages: [
      {
        name: 'Festive Entrance',
        pricePaise: 329900,
        inclusions: ['Marigold door toran', 'Balcony fairy light curtain', '12 diya holders'],
      },
      {
        name: 'Full Home Glow',
        pricePaise: 499900,
        inclusions: ['Entrance + living room drapes', 'Brass urli floral bowl', '24 diyas'],
      },
    ],
  },
  {
    title: 'Christmas & New Year Sparkle Lounge',
    slug: 'christmas-new-year-sparkle-lounge',
    shortDescription: 'Emerald, crimson, and gold balloon garland with 2027 foil backdrop.',
    description:
      'Host an effortless house party with a shimmering foil fringe wall, festive balloon garland, and warm fairy lighting.',
    basePricePaise: 289900,
    compareAtPricePaise: null,
    badge: 'NONE',
    durationMinutes: 75,
    minLeadHours: 6,
    isFeatured: false,
    categorySlugs: ['festive-decor', 'balloon-and-room-decor'],
    addonNames: ['Fairy Lights', 'Balloon Arch', 'Photographer'],
    packages: [
      {
        name: 'Party Corner',
        pricePaise: 289900,
        inclusions: ['Foil fringe photo wall', '120 festive balloons', 'Fairy light string'],
      },
      {
        name: 'Countdown Lounge',
        pricePaise: 419900,
        inclusions: ['Full shimmer wall', '200 balloons', 'LED countdown props'],
      },
    ],
  },
];

export const MUMBAI_SERVICE_AREAS = [
  { pincode: '400001', areaName: 'Fort / Colaba', travelChargePaise: 29900 },
  { pincode: '400016', areaName: 'Mahim', travelChargePaise: 0 },
  { pincode: '400021', areaName: 'Nariman Point', travelChargePaise: 29900 },
  { pincode: '400049', areaName: 'Juhu', travelChargePaise: 0 },
  { pincode: '400050', areaName: 'Bandra West', travelChargePaise: 0 },
  { pincode: '400051', areaName: 'Bandra East / BKC', travelChargePaise: 0 },
  { pincode: '400053', areaName: 'Andheri West', travelChargePaise: 0 },
  { pincode: '400064', areaName: 'Malad West', travelChargePaise: 19900 },
  { pincode: '400069', areaName: 'Andheri East', travelChargePaise: 0 },
  { pincode: '400070', areaName: 'Kurla', travelChargePaise: 19900 },
  { pincode: '400076', areaName: 'Powai', travelChargePaise: 19900 },
  { pincode: '400092', areaName: 'Borivali West', travelChargePaise: 39900 },
];

export const DEFAULT_CUSTOMISATION_FIELDS = [
  { key: 'banner_name', label: 'Name on Banner / Backdrop', type: 'text', required: true },
  { key: 'milestone_age', label: 'Age / Milestone Year (optional)', type: 'text', required: false },
  {
    key: 'colour_preference',
    label: 'Preferred Colour Palette',
    type: 'text',
    required: true,
  },
];

export const SAMPLE_REVIEWS = [
  {
    experienceSlug: 'rose-gold-sequins-birthday-backdrop',
    reviewerName: 'Aarav Mehta',
    rating: 5,
    comment: 'Team arrived right on time in Bandra and the rose-gold wall looked stunning.',
  },
  {
    experienceSlug: 'rose-gold-sequins-birthday-backdrop',
    reviewerName: 'Sneha Kulkarni',
    rating: 5,
    comment: 'Super neat installation and they left zero mess behind.',
  },
  {
    experienceSlug: 'midnight-terrace-candlelight-dinner',
    reviewerName: 'Rohan Deshmukh',
    rating: 5,
    comment: 'Best anniversary surprise! The canopy and lanterns looked magical.',
  },
  {
    experienceSlug: 'anniversary-red-gold-canopy-setup',
    reviewerName: 'Priya Nair',
    rating: 4,
    comment: 'Lovely fairy lights and balloon arrangement; would definitely book again.',
  },
  {
    experienceSlug: 'oh-baby-pastel-cloud-baby-shower',
    reviewerName: 'Neha Kapoor',
    rating: 5,
    comment: 'Pastel shades matched our theme perfectly. Guests loved the photo corner.',
  },
  {
    experienceSlug: 'marry-me-rooftop-proposal-arch',
    reviewerName: 'Kabir Sharma',
    rating: 5,
    comment: 'Everything was ready before we reached the terrace. Unforgettable evening!',
  },
  {
    experienceSlug: 'jungle-safari-kids-birthday-theme',
    reviewerName: 'Divya Joshi',
    rating: 4,
    comment: 'Kids adored the animal standees and balloon arch.',
  },
  {
    experienceSlug: 'balcony-boho-fairy-light-dinner',
    reviewerName: 'Siddharth Rao',
    rating: 5,
    comment: 'Turned our small Juhu balcony into a cozy private lounge.',
  },
];
