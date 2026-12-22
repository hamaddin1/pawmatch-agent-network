/*
 * PawMatch Agent Network — browser runtime.
 * Everything runs locally: no server, account, fee, card, or network call.
 * The compatibility model/weights and sample pets are carried over from the
 * existing PawMatch Fund demo. The % is a compatibility estimate, NOT an
 * adoption-success probability. Sponsor meals are SIMULATED only.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.PawMatchAgents = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MANIFEST = {
    manifestVersion: "1.0.0",
    networkId: "pawmatch-agent-network",
    agents: [
      { id: "guide", name: "Guide Agent", capabilities: ["route-to-match", "route-to-sponsor", "explain-network", "explain-honesty-limits"] },
      { id: "match", name: "Match Agent", capabilities: ["score-six-sample-pets", "rank-top-three", "explain-match-reasons", "explain-match-warnings"] },
      { id: "sponsor", name: "Sponsor Agent", capabilities: ["check-60-percent-threshold", "explain-simulated-meal-eligibility", "refuse-real-payment-or-claim"] }
    ]
  };

  const MODEL = { w: [2.2810, 1.9214, 1.4891, 1.3798, 0.4738, 0.5324], b: -6.2470 };
  const SPONSOR_THRESHOLD = 60;

  const PETS = [
    { id: "milo", name: "Milo", kind: "Cat", trait: "calm, apartment-friendly", home: 0, energy: 0, kidSafe: 1, monthlyCost: 70, careHrs: 1, expNeed: 0, mealRM: 2, emoji: "🐱" },
    { id: "bella", name: "Bella", kind: "Dog", trait: "playful, loves a yard", home: 2, energy: 2, kidSafe: 2, monthlyCost: 180, careHrs: 3, expNeed: 1, mealRM: 5, emoji: "🐶" },
    { id: "kopi", name: "Kopi", kind: "Cat", trait: "gentle with children", home: 1, energy: 1, kidSafe: 2, monthlyCost: 90, careHrs: 1.5, expNeed: 0, mealRM: 3, emoji: "🐱" },
    { id: "raja", name: "Raja", kind: "Dog", trait: "active hiking buddy", home: 2, energy: 2, kidSafe: 1, monthlyCost: 200, careHrs: 4, expNeed: 2, mealRM: 6, emoji: "🐕" },
    { id: "siti", name: "Siti", kind: "Cat", trait: "quiet senior, lap cat", home: 0, energy: 0, kidSafe: 2, monthlyCost: 60, careHrs: 1, expNeed: 0, mealRM: 2, emoji: "🐈" },
    { id: "ahboy", name: "Ah Boy", kind: "Dog", trait: "easy-going family dog", home: 1, energy: 1, kidSafe: 2, monthlyCost: 140, careHrs: 2.5, expNeed: 1, mealRM: 4, emoji: "🐶" }
  ];

  function clampNumber(value, lo, hi, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  }

  // Six public inputs (names match agents.json). Short aliases from the
  // original PawMatch demo (act/exp/hrs/bud) are also accepted.
  function clampInputs(input) {
    const u = input || {};
    return {
      home: clampNumber(u.home, 0, 2, 0),
      activity: clampNumber(u.activity !== undefined ? u.activity : u.act, 0, 2, 1),
      kids: clampNumber(u.kids, 0, 2, 0),
      experience: clampNumber(u.experience !== undefined ? u.experience : u.exp, 0, 2, 0),
      hoursPerDay: clampNumber(u.hoursPerDay !== undefined ? u.hoursPerDay : u.hrs, 0, 16, 3),
      budgetRMPerMonth: clampNumber(u.budgetRMPerMonth !== undefined ? u.budgetRMPerMonth : u.bud, 0, 2000, 150)
    };
  }

  function fitFeatures(pet, user) {
    return [
      1 - Math.abs(pet.home - user.home) / 2,
      1 - Math.abs(pet.energy - user.activity) / 2,
      user.kids === 0 ? 1 : (pet.kidSafe >= user.kids ? 1 : 0.25),
      user.budgetRMPerMonth >= pet.monthlyCost ? 1 : Math.max(0, user.budgetRMPerMonth / Math.max(1, pet.monthlyCost)),
      user.hoursPerDay >= pet.careHrs ? 1 : Math.max(0, user.hoursPerDay / Math.max(0.1, pet.careHrs)),
      user.experience >= pet.expNeed ? 1 : 0.4
    ];
  }

  function explain(pet, user, features) {
    const reasons = [];
    const warnings = [];
    const checks = [
      [features[0] >= 0.99, "your home type suits " + pet.name, "your home may be too small for this pet"],
      [features[1] >= 0.99, "energy levels match yours", "energy level differs a lot from yours"],
      [features[2] >= 0.99, user.kids === 0 ? "no kids constraint in your home" : "known to be gentle with kids", "not yet proven with young kids"],
      [features[3] >= 0.99, "monthly cost fits your budget", "monthly cost is above your budget"],
      [features[4] >= 0.99, "your daily time covers the care needed", "needs more daily time than you have"],
      [features[5] >= 0.99, "your experience fits this pet", "needs a more experienced owner"]
    ];
    checks.forEach(function (c) { (c[0] ? reasons : warnings).push(c[0] ? c[1] : c[2]); });
    return { reasons: reasons, warnings: warnings };
  }

  function scorePet(pet, rawInput) {
    const user = clampInputs(rawInput);
    const features = fitFeatures(pet, user);
    let z = MODEL.b;
    features.forEach(function (f, i) { z += MODEL.w[i] * f; });
    const percent = 100 / (1 + Math.exp(-z));
    const notes = explain(pet, user, features);
    return {
      petId: pet.id, name: pet.name, kind: pet.kind, trait: pet.trait, emoji: pet.emoji,
      monthlyCostRM: pet.monthlyCost, mealRM: pet.mealRM,
      compatibilityPercent: Math.round(percent * 10) / 10,
      reasons: notes.reasons, warnings: notes.warnings
    };
  }

  function matchPets(rawInput, limit) {
    const n = limit === undefined ? 3 : Math.max(1, Math.min(PETS.length, Math.floor(limit) || 3));
    return PETS.map(function (pet) { return scorePet(pet, rawInput); })
      .sort(function (a, b) { return b.compatibilityPercent - a.compatibilityPercent || a.name.localeCompare(b.name); })
      .slice(0, n);
  }

  function sponsorEligibility(petId, compatibilityPercent) {
    const pet = PETS.find(function (p) { return p.id === String(petId || "").toLowerCase(); }) || null;
    const pct = clampNumber(compatibilityPercent, 0, 100, 0);
    const eligible = Boolean(pet) && pct >= SPONSOR_THRESHOLD;
    return {
      petId: pet ? pet.id : null,
      petName: pet ? pet.name : null,
      compatibilityPercent: Math.round(pct * 10) / 10,
      thresholdPercent: SPONSOR_THRESHOLD,
      eligible: eligible,
      simulated: true,
      simulatedMealRM: eligible ? pet.mealRM : 0,
      reply: !pet
        ? "SIMULATED: I could not find that pet, so no simulated meal eligibility can be shown."
        : eligible
          ? "SIMULATED: " + pet.name + " is at " + pct.toFixed(1) + "% (60%+), so this demo shows a simulated RM" + pet.mealRM + " sponsor meal. No real sponsor, payment, meal, or claim exists."
          : "SIMULATED: " + pet.name + " is at " + pct.toFixed(1) + "%, below the 60% threshold, so no simulated sponsor meal is eligible this time."
    };
  }

  function guideRoute(message) {
    const text = String(message || "").toLowerCase();
    const sponsorWords = ["sponsor", "meal", "khana", "eligib", "fund", "paisa", "payment", "claim", "60"];
    const matchWords = ["pet", "cat", "dog", "billi", "kutta", "match", "adopt", "apartment", "ghar", "bach", "kid", "budget", "milo", "bella", "kopi", "raja", "siti", "ah boy"];
    const hit = function (words) { return words.some(function (w) { return text.indexOf(w) !== -1; }); };
    if (hit(sponsorWords)) {
      return { route: "sponsor", confidence: 0.9, reply: "Main aap ko Sponsor Agent ke paas bhej raha hoon. Yaad rahe: sponsor meal is demo mein SIMULATED hai — asal sponsor, payment ya claim nahi hai. (Routing you to the Sponsor Agent; the meal is simulated only.)" };
    }
    if (hit(matchWords)) {
      return { route: "match", confidence: 0.9, reply: "Main aap ko Match Agent ke paas bhej raha hoon — 6 inputs se top-3 pets wajah ke saath milenge. (Routing you to the Match Agent for a top-3 match with reasons.)" };
    }
    return { route: "guide", confidence: 0.5, reply: "Main Guide Agent hoon. Pet dhoondna hai to 'match' likhen, sponsor meal samajhna hai to 'sponsor' likhen. Sab kuch browser mein chalta hai — server, account, fee ya card nahi. (Ask for a pet match or about the simulated sponsor meal.)" };
  }

  function handleMessage(agentId, payload) {
    const data = payload || {};
    if (agentId === "guide") return Object.assign({ agent: "guide" }, guideRoute(data.message));
    if (agentId === "match") {
      const topThree = matchPets(data.inputs || data, 3);
      return { agent: "match", topThree: topThree, reply: "Top match: " + topThree[0].name + " (" + topThree[0].compatibilityPercent.toFixed(1) + "% compatibility estimate)." };
    }
    if (agentId === "sponsor") return Object.assign({ agent: "sponsor" }, sponsorEligibility(data.petId, data.compatibilityPercent));
    return { agent: "guide", route: "guide", confidence: 0, reply: "Unknown agent. Available agents: guide, match, sponsor." };
  }

  return {
    MANIFEST: MANIFEST, MODEL: MODEL, PETS: PETS, SPONSOR_THRESHOLD: SPONSOR_THRESHOLD,
    clampInputs: clampInputs, scorePet: scorePet, matchPets: matchPets,
    sponsorEligibility: sponsorEligibility, guideRoute: guideRoute, handleMessage: handleMessage
  };
});
