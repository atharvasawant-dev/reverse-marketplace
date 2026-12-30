const PRANK_PATTERNS = [
  { regex: /\b(joke|prank|jk|lol|lmao|rofl|fake|troll|dummy|blah|asdf|qwerty|zxcv)\b/i, reason: 'This looks like a test or joke request rather than a real booking.' },
  { regex: /\b(unicorn|alien|spaceship|time machine|dragon|superpower|moon ticket|teleport)\b/i, reason: 'Fictional or impossible items cannot be posted to local vendors.' },
  {
    regex: /(?<!-)\bfree\b(?!\s+(?:delivery|shipping|setup|teardown|tasting|breakfast|parking|pickup|drop|candles?|topper|revisions?|support|wifi|wi-fi|consultation|inspection|cancellation|quote|trial)\b)/i,
    reason: 'Bounties require a realistic paid budget—free requests are blocked to protect vendors.',
  },
  { regex: /\b(nothing|₹0|rs\.?\s*0|\b0\s*(?:rupees|rs|inr))\b/i, reason: 'Bounties require a realistic paid budget—zero-budget requests are blocked to protect vendors.' },
];

const HIGH_VALUE_KEYWORDS = [
  { regex: /\b(iphone\s*1[3-9]|macbook|ps5|playstation|rolex|diamond|lamborghini|ferrari|bmw|mercedes|ducati|harley)\b/i, minBudget: 25000, label: 'luxury/high-value item' },
  { regex: /\b(wedding\s+(?:cake|catering|decor|shoot|photo|video|planner))\b/i, minBudget: 4000, label: 'wedding service' },
  { regex: /\b(wedding)\b/i, minBudget: 3500, label: 'wedding booking' },
  { regex: /\b(villa|farmhouse|private pool|resort)\b/i, minBudget: 3000, label: 'villa or private-pool stay' },
  { regex: /\b(mvp|mobile app|full[- ]?stack|saas)\b/i, minBudget: 8000, label: 'software MVP build' },
];

const CATEGORY_MIN_BUDGET = {
  'Bakery & Catering': 350,
  'Weekend Stay': 1500,
  'Boutique Stay': 1500,
  'Freelance / Tech': 1500,
  'Tech & Design': 1500,
  Events: 1000,
  'Events & Decor': 1000,
  Photography: 1200,
  'Home & Repairs': 300,
  Custom: 250,
  'Custom Service': 250,
};

function hasGibberish(text) {
  const cleaned = text.trim();
  if (cleaned.length < 4) {
    return 'Request is too short. Describe what you need clearly so vendors can quote accurately.';
  }

  // Only symbols or digits
  const lettersOnly = cleaned.replace(/[^a-zA-Z]/g, '');
  if (lettersOnly.length < 3) {
    return 'Please describe your request in plain words—symbols or numbers alone are blocked.';
  }

  // Repeated single character runs like "aaaaaa" or "xxxxx"
  if (/(.)\1{4,}/i.test(cleaned)) {
    return 'This text looks like repeated characters or gibberish. Please enter a real request.';
  }

  // Check tokens for keyboard mash / vowel-starved nonsense
  const words = cleaned
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^a-z]/g, ''))
    .filter((w) => w.length >= 4);

  if (words.length > 0) {
    let weirdCount = 0;
    for (const w of words) {
      const vowels = (w.match(/[aeiou]/g) || []).length;
      const consonantRun = /[bcdfghjklmnpqrstvwxyz]{6,}/i.test(w);
      const lowVowel = w.length >= 6 && vowels === 0;
      const mashSeq = /(asdf|sdfg|dfgh|fghj|ghjk|hjkl|qwer|wert|erty|zxcv|xcvb|vbnm)/.test(w);
      if (consonantRun || lowVowel || mashSeq) {
        weirdCount += 1;
      }
    }
    if (weirdCount >= 1 && weirdCount / words.length >= 0.4) {
      return 'That looks like gibberish or keyboard mash. Please write a real request before launching.';
    }
  }

  return null;
}

function extractHeadcount(text) {
  const m = text.match(/\b(?:for\s+)?(\d{1,4})\s*(?:people|guests?|pax|persons?|friends?|kids?)\b/i);
  if (!m) return null;
  const n = parseInt(m[1], 10);
  return Number.isFinite(n) && n >= 2 && n <= 2000 ? n : null;
}

function formatINRPlain(amount) {
  return `₹${Math.round(amount).toLocaleString('en-IN')}`;
}

export function validateBountySanity({ prompt = '', title = '', category = 'Custom Service', maxBudget = 0, mustHaves = [] }) {
  const combined = `${prompt} ${title} ${Array.isArray(mustHaves) ? mustHaves.join(' ') : ''}`.trim();
  const budget = Math.round(Number(maxBudget));

  // 1. Gibberish check
  const gibberishReason = hasGibberish(title || prompt);
  if (gibberishReason) {
    return {
      ok: false,
      code: 'GIBBERISH',
      reason: gibberishReason,
      suggestion: 'Try: "Eggless birthday cake for 15 people in Borivali under ₹3,500 by Saturday evening."',
      suggestedMinBudget: null,
    };
  }

  // 2. Prank / joke / free keyword check
  for (const rule of PRANK_PATTERNS) {
    if (rule.regex.test(combined)) {
      return {
        ok: false,
        code: 'PRANK_KEYWORD',
        reason: rule.reason,
        suggestion: 'Edit your request with a genuine need and fair budget so vendors can bid seriously.',
        suggestedMinBudget: null,
      };
    }
  }

  // 3. Invalid or absurdly tiny budget
  if (!Number.isFinite(budget) || budget < 200) {
    return {
      ok: false,
      code: 'BUDGET_TOO_LOW',
      reason: `A max budget of ${Number.isFinite(budget) ? formatINRPlain(budget) : '₹0'} is too low for a custom service bounty.`,
      suggestion: 'Increase your budget to at least ₹350 (or higher depending on scope) before launching.',
      suggestedMinBudget: 350,
    };
  }

  // 4. High-value item / wedding / villa / MVP floor check
  for (const rule of HIGH_VALUE_KEYWORDS) {
    if (rule.regex.test(combined) && budget < rule.minBudget) {
      return {
        ok: false,
        code: 'REALISM_FLOOR',
        reason: `${formatINRPlain(budget)} is unrealistic for a ${rule.label}. Vendors won't bid on impossible budgets.`,
        suggestion: `Typical floor starts around ${formatINRPlain(rule.minBudget)}. Please adjust your budget cap.`,
        suggestedMinBudget: rule.minBudget,
      };
    }
  }

  // 5. Headcount-aware math (catches "wedding cake for 200 people under ₹300" etc.)
  const headcount = extractHeadcount(combined);
  if (headcount) {
    const perPerson = budget / headcount;
    if (category === 'Bakery & Catering') {
      const isWedding = /\bwedding\b/i.test(combined);
      const minPerHead = isWedding ? 180 : 95;
      if (perPerson < minPerHead) {
        const recommended = Math.ceil((headcount * minPerHead) / 500) * 500;
        return {
          ok: false,
          code: 'PER_PERSON_UNREALISTIC',
          reason: `${formatINRPlain(budget)} for ${headcount} people works out to just ${formatINRPlain(perPerson)}/person — too low for ${isWedding ? 'a wedding cake/catering order' : 'fresh custom bakery or catering'}.`,
          suggestion: `Adjust budget to around ${formatINRPlain(recommended)}+ or lower the guest count.`,
          suggestedMinBudget: recommended,
        };
      }
    } else if ((category === 'Boutique Stay' || category === 'Weekend Stay') && perPerson < 500) {
      const recommended = Math.ceil((headcount * 750) / 500) * 500;
      return {
        ok: false,
        code: 'PER_PERSON_UNREALISTIC',
        reason: `${formatINRPlain(budget)} for ${headcount} guests is only ${formatINRPlain(perPerson)}/guest — below local boutique stay rates.`,
        suggestion: `Adjust budget to at least ${formatINRPlain(recommended)} so verified hosts can respond.`,
        suggestedMinBudget: recommended,
      };
    } else if ((category === 'Events & Decor' || category === 'Events') && headcount >= 30 && perPerson < 60) {
      const recommended = Math.ceil((headcount * 80) / 500) * 500;
      return {
        ok: false,
        code: 'PER_PERSON_UNREALISTIC',
        reason: `${formatINRPlain(budget)} is unrealistic for an event serving ${headcount} guests.`,
        suggestion: `Raise your max budget to roughly ${formatINRPlain(recommended)}+ before launching.`,
        suggestedMinBudget: recommended,
      };
    }
  }

  // 6. General category minimum
  const catMin = CATEGORY_MIN_BUDGET[category] || 250;
  if (budget < catMin) {
    return {
      ok: false,
      code: 'CATEGORY_FLOOR',
      reason: `${formatINRPlain(budget)} is below the realistic starting rate for ${category}.`,
      suggestion: `Set a max budget of at least ${formatINRPlain(catMin)} to attract real bids.`,
      suggestedMinBudget: catMin,
    };
  }

  return {
    ok: true,
    code: 'OK',
    reason: null,
    suggestion: null,
    suggestedMinBudget: null,
  };
}
