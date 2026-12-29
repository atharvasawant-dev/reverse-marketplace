const CATEGORY_RULES = [
  {
    category: 'Bakery & Catering',
    keywords: [
      'cake', 'eggless', 'dessert', 'bakery', 'pastry', 'cupcake', 'catering',
      'dinner', 'lunch', 'brunch', 'biryani', 'food', 'snacks', 'tiffin', 'buffet',
      'chef', 'baker', 'brownie', 'cookies', 'platter', 'charcuterie', 'meal',
    ],
  },
  {
    category: 'Boutique Stay',
    keywords: [
      'homestay', 'villa', 'airbnb', 'resort', 'stay', 'hotel', 'cabin',
      'bungalow', 'cottage', 'getaway', 'weekend stay', 'pool', 'chalet',
      'farmhouse', 'room', 'suite', 'bnb', 'staycation',
    ],
  },
  {
    category: 'Tech & Design',
    keywords: [
      'mvp', 'website', 'app', 'landing page', 'react', 'nextjs', 'next.js',
      'figma', 'ui/ux', 'ui', 'ux', 'design', 'logo', 'branding', 'developer',
      'freelance', 'sprint', 'dashboard', 'shopify', 'wordpress', 'saas', 'api',
      'deck', 'pitch deck', 'prototype', 'mobile app',
    ],
  },
  {
    category: 'Photography',
    keywords: [
      'photo', 'photographer', 'photography', 'shoot', 'photoshoot', 'candid',
      'wedding', 'reel', 'video', 'videographer', 'portrait', 'headshot',
      'drone', 'cinematographer', 'editing',
    ],
  },
  {
    category: 'Events & Decor',
    keywords: [
      'decor', 'decoration', 'balloon', 'birthday', 'party', 'setup', 'floral',
      'flowers', 'bouquet', 'dj', 'music', 'band', 'host', 'emcee', 'event',
      'stage', 'lighting', 'surprise', 'proposal', 'anniversary',
    ],
  },
  {
    category: 'Home & Repairs',
    keywords: [
      'cleaning', 'deep clean', 'plumber', 'electrician', 'ac repair', 'ac',
      'carpenter', 'painter', 'painting', 'pest', 'moving', 'packers', 'sofa',
      'repair', 'salon', 'makeup', 'mehndi', 'mehendi', 'grooming', 'tailor',
    ],
  },
];

const KNOWN_LOCATIONS = [
  'Borivali West', 'Borivali East', 'Borivali',
  'Bandra West', 'Bandra East', 'Bandra Bandstand', 'Bandra',
  'Andheri West', 'Andheri East', 'Andheri',
  'Malad West', 'Malad', 'Kandivali', 'Goregaon', 'Juhu', 'Powai',
  'Lower Parel', 'Worli', 'Dadar', 'Colaba', 'Santacruz', 'Khar', 'Thane',
  'Navi Mumbai', 'Mumbai', 'Alibaug', 'Kashid', 'Lonavala', 'Mahabaleshwar',
  'Karjat', 'Igatpuri', 'Pune', 'Koregaon Park', 'Baner',
  'Koramangala', 'Indiranagar', 'HSR Layout', 'Whitefield', 'Jayanagar', 'Bengaluru', 'Bangalore',
  'Goa', 'Anjuna', 'Assagao', 'North Goa', 'South Goa',
  'Delhi', 'New Delhi', 'Gurgaon', 'Gurugram', 'Noida', 'Hauz Khas',
  'Hyderabad', 'Banjara Hills', 'Jubilee Hills', 'Chennai', 'Kolkata', 'Jaipur', 'Udaipur',
];

const TAG_PATTERNS = [
  { regex: /\beggless\b/i, label: 'Eggless' },
  { regex: /\bvegan\b/i, label: 'Vegan' },
  { regex: /\bgluten[- ]?free\b/i, label: 'Gluten-Free' },
  { regex: /\bsugar[- ]?free\b/i, label: 'Sugar-Free' },
  { regex: /\bdessert table\b/i, label: 'Dessert Table' },
  { regex: /\bcustom (?:topper|design|theme)\b/i, label: 'Custom Design' },
  { regex: /\bsame[- ]?day\b/i, label: 'Same-Day' },
  { regex: /\bfree delivery\b/i, label: 'Delivery Included' },
  { regex: /\bdelivery\b/i, label: 'Delivery Needed' },
  { regex: /\bpet[- ]?friendly\b/i, label: 'Pet Friendly' },
  { regex: /\bprivate pool\b/i, label: 'Private Pool' },
  { regex: /\bpool\b/i, label: 'Pool Access' },
  { regex: /\bbreakfast\b/i, label: 'Breakfast Included' },
  { regex: /\bwi[- ]?fi\b/i, label: 'High-Speed Wi-Fi' },
  { regex: /\bsea[- ]?view\b/i, label: 'Sea View' },
  { regex: /\bparking\b/i, label: 'Parking' },
  { regex: /\bmobile[- ]?responsive\b/i, label: 'Responsive UI' },
  { regex: /\bdark mode\b/i, label: 'Dark Mode' },
  { regex: /\bfigma\b/i, label: 'Figma File' },
  { regex: /\breact\b/i, label: 'React' },
  { regex: /\bnext\.?js\b/i, label: 'Next.js' },
  { regex: /\bauth(?:entication)?\b/i, label: 'Auth Flow' },
  { regex: /\bstripe|razorpay|payments?\b/i, label: 'Payments' },
  { regex: /\bsunset\b/i, label: 'Golden Hour' },
  { regex: /\bcandid\b/i, label: 'Candid Style' },
  { regex: /\breels?\b/i, label: 'Edited Reels' },
  { regex: /\bdrone\b/i, label: 'Drone Shots' },
  { regex: /\braw\b/i, label: 'RAW Files' },
  { regex: /\bballoon(?:s)?\b/i, label: 'Balloon Arch' },
  { regex: /\bflowers?|floral\b/i, label: 'Fresh Florals' },
  { regex: /\bsetup\b/i, label: 'Full Setup' },
  { regex: /\bdeep clean(?:ing)?\b/i, label: 'Deep Clean' },
  { regex: /\beco[- ]?friendly\b/i, label: 'Eco-Friendly' },
  { regex: /\bverified\b/i, label: 'Verified Only' },
  { regex: /\blive\b/i, label: 'Live Demo' },
  { regex: /\bremote\b/i, label: 'Remote OK' },
  { regex: /\bdeploy(?:ed|ment)?\b/i, label: 'Deployed Live' },
  { regex: /\bboutique\b/i, label: 'Boutique Vibe' },
];

function cleanSpaces(str) {
  return str.replace(/\s+/g, ' ').trim();
}

function titleCase(str) {
  return cleanSpaces(str)
    .split(' ')
    .map((word) => {
      if (!word) return word;
      if (/^[A-Z0-9/+&-]{2,}$/.test(word)) return word;
      return word.charAt(0).toUpperCase() + word.slice(1);
    })
    .join(' ');
}

function parseBudget(text) {
  // Match "under ₹3,500", "below Rs 15k", "max 45000", "₹14,000", "1.2L", "budget 8.5k"
  const budgetPatterns = [
    /(?:under|below|max|maximum|within|budget|upto|up to|around|≤|<=)\s*(?:₹|rs\.?|inr|usd|\$)?\s*([\d,]+(?:\.\d+)?)\s*(k|lakh|lakhs|lac|l)?\b/i,
    /(?:₹|rs\.?|inr|\$)\s*([\d,]+(?:\.\d+)?)\s*(k|lakh|lakhs|lac|l)?\b/i,
    /\b([\d,]+(?:\.\d+)?)\s*(k|lakh|lakhs|lac)\b/i,
  ];

  for (const pattern of budgetPatterns) {
    const match = text.match(pattern);
    if (match) {
      let raw = parseFloat(match[1].replace(/,/g, ''));
      const unit = (match[2] || '').toLowerCase();
      if (unit === 'k') raw *= 1000;
      if (unit === 'lakh' || unit === 'lakhs' || unit === 'lac' || unit === 'l') raw *= 100000;
      if (Number.isFinite(raw) && raw >= 100 && raw <= 5000000) {
        return { value: Math.round(raw), matched: match[0] };
      }
    }
  }
  return { value: 5000, matched: '' };
}

function parseLocation(text) {
  if (/\bremote(?:ly)?\b/i.test(text)) {
    const pairedCity = KNOWN_LOCATIONS.find((loc) =>
      new RegExp(`\\b${loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(text)
    );
    return pairedCity ? `Remote / ${pairedCity}` : 'Remote';
  }

  for (const loc of KNOWN_LOCATIONS) {
    const regex = new RegExp(`\\b${loc.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (regex.test(text)) {
      return loc;
    }
  }

  const prepositionMatch = text.match(
    /\b(?:in|at|near|around)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+){0,2})/
  );
  if (prepositionMatch) {
    const candidate = cleanSpaces(prepositionMatch[1]);
    if (!/^(Under|Below|By|Before|Max|Saturday|Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Tomorrow|Tonight|This|Next)$/i.test(candidate)) {
      return candidate;
    }
  }

  return 'Mumbai (Local)';
}

function parseDeadline(text) {
  const patterns = [
    /\b(?:by|before|on|for)\s+((?:this|next)\s+(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|weekend|week|month)(?:\s+(?:morning|afternoon|evening|night))?)/i,
    /\b(?:by|before|on)\s+((?:monday|tuesday|wednesday|thursday|friday|saturday|sunday)(?:\s+(?:morning|afternoon|evening|night|\d{1,2}(?::\d{2})?\s*(?:am|pm)?))?)/i,
    /\b(?:by|before)\s+(tomorrow(?:\s+(?:morning|afternoon|evening|night|\d{1,2}(?::\d{2})?\s*(?:am|pm)?))?|tonight|today(?:\s+(?:evening|night))?)/i,
    /\b(within\s+\d+\s*(?:hours?|hrs?|days?|weeks?|wks?))/i,
    /\b(in\s+\d+\s*(?:hours?|hrs?|days?|weeks?))/i,
    /\b(this\s+(?:weekend|friday|saturday|sunday|fri[\s–-]+sun)(?:\s+(?:evening|morning))?)/i,
    /\b(next\s+(?:weekend|week|monday|tuesday|wednesday|thursday|friday|saturday|sunday))/i,
    /\b(tomorrow(?:\s+(?:morning|afternoon|evening|night|\d{1,2}(?::\d{2})?\s*(?:am|pm)?))?)/i,
    /\b(tonight|same[- ]day|today\s+evening|asap)\b/i,
    /\b((?:mon|tue|wed|thu|fri|sat|sun)(?:day)?\s*(?:–|-|to)\s*(?:mon|tue|wed|thu|fri|sat|sun)(?:day)?)\b/i,
    /\b((?:saturday|sunday|friday|monday|tuesday|wednesday|thursday)\s+(?:morning|afternoon|evening|night|\d{1,2}\s*(?:am|pm)))\b/i,
    /\b(\d{1,2}[- ]?(?:day|week|hour|hr)s?)\b/i,
  ];

  for (const regex of patterns) {
    const match = text.match(regex);
    if (match && match[1]) {
      const value = cleanSpaces(match[1]);
      if (/^asap$/i.test(value)) return 'Today / ASAP';
      if (/^same[- ]day$/i.test(value)) return 'Same-Day';
      return titleCase(value);
    }
  }
  return 'This Weekend';
}

function parseCategory(text) {
  const lower = text.toLowerCase();
  let best = { category: 'Custom Service', score: 0 };
  for (const rule of CATEGORY_RULES) {
    let score = 0;
    for (const kw of rule.keywords) {
      if (lower.includes(kw)) {
        score += kw.includes(' ') ? 2 : 1;
      }
    }
    if (score > best.score) {
      best = { category: rule.category, score };
    }
  }
  return best.category;
}

function parseMustHaves(text) {
  const tags = [];
  const seen = new Set();

  const pushTag = (label) => {
    const key = label.toLowerCase();
    if (!seen.has(key) && tags.length < 5) {
      seen.add(key);
      tags.push(label);
    }
  };

  for (const item of TAG_PATTERNS) {
    if (item.regex.test(text)) {
      pushTag(item.label);
    }
  }

  // Headcount / people / guests
  const peopleMatch = text.match(/\b(?:for\s+)?(\d{1,3})\s*(people|guests?|pax|persons?|friends?|kids?)\b/i);
  if (peopleMatch) {
    const unit = peopleMatch[2].toLowerCase().startsWith('guest') ? 'Guests'
      : peopleMatch[2].toLowerCase().startsWith('kid') ? 'Kids'
      : 'People';
    pushTag(`${peopleMatch[1]} ${unit}`);
  }

  // Rooms / BHK
  const bhkMatch = text.match(/\b(\d)\s*(bhk|bedroom|bedrooms)\b/i);
  if (bhkMatch) {
    pushTag(`${bhkMatch[1]} BHK`);
  }

  // Hours / Duration
  const durationMatch = text.match(/\b(\d)\s*[- ]?(?:hour|hr)\s*(?:shoot|session|gig|slot)?\b/i);
  if (durationMatch && !tags.some((t) => /hour/i.test(t))) {
    pushTag(`${durationMatch[1]}-Hour Slot`);
  }

  // Weight (for cakes)
  const weightMatch = text.match(/\b(\d(?:\.\d)?)\s*(kg|kgs|pound|lb)\b/i);
  if (weightMatch) {
    pushTag(`${weightMatch[1]} ${weightMatch[2].toUpperCase()}`);
  }

  // Sprint / MVP duration
  if (/\b1[- ]?week\b|\b7[- ]?day\b/i.test(text)) {
    pushTag('7-Day Sprint');
  }

  if (tags.length === 0) {
    pushTag('Fixed Quote');
    pushTag('No Spam Calls');
  }

  return tags;
}

function buildTitle(text, category) {
  let cleaned = cleanSpaces(text)
    .replace(/^(?:i\s+)?(?:need|looking for|want|require|searching for|book|find me)\s+(?:an?|some|the)?\s*/i, '')
    .replace(/\b(?:under|below|max|maximum|within|budget|upto|up to)\s*(?:₹|rs\.?|inr|\$)?\s*[\d,.]+\s*(?:k|lakh|lakhs|lac|l)?\b/gi, '')
    .replace(/\b(?:by|before)\s+(?:this|next)?\s*(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|tomorrow|tonight|today|weekend|week)(?:\s+(?:morning|afternoon|evening|night|\d{1,2}(?::\d{2})?\s*(?:am|pm)?))?\b/gi, '')
    .replace(/\bwithin\s+\d+\s*(?:hours?|hrs?|days?|weeks?)\b/gi, '')
    .replace(/\b(?:in|at|near)\s+[A-Za-z]+(?:\s+(?:West|East|Bandstand|Park|Layout|Hills|Goa))?\b/gi, '')
    .replace(/[,.;:]+$/g, '')
    .replace(/\s+(?:for|with|by|in|at|on|under|and|\+)$/i, '');

  cleaned = cleanSpaces(cleaned);

  if (cleaned.length < 4) {
    return `${category} Bounty`;
  }
  if (cleaned.length > 54) {
    cleaned = cleaned.slice(0, 51).replace(/\s+\S*$/, '') + '…';
  }
  return titleCase(cleaned);
}

export function parseBountyPrompt(rawText) {
  const prompt = cleanSpaces(String(rawText || ''));
  if (!prompt) {
    return {
      prompt: '',
      title: '',
      category: 'Custom Service',
      maxBudget: 3500,
      location: 'Mumbai',
      deadline: 'This Weekend',
      mustHaves: [],
    };
  }

  const category = parseCategory(prompt);
  const { value: maxBudget } = parseBudget(prompt);
  const location = parseLocation(prompt);
  const deadline = parseDeadline(prompt);
  const mustHaves = parseMustHaves(prompt);
  const title = buildTitle(prompt, category);

  return {
    prompt,
    title,
    category,
    maxBudget,
    location,
    deadline,
    mustHaves,
  };
}
