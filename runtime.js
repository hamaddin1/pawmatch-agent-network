/*
 * PawMatch Agent Network — browser runtime (v1.1.0).
 * Everything runs locally: no server, account, fee, card, or network call.
 * The compatibility model/weights and sample pets are carried over from the
 * existing PawMatch Fund demo and extended with two extra inputs
 * (preferred kind, hours the pet is alone). The % is a compatibility
 * estimate, NOT an adoption-success probability. Sponsor meals are
 * SIMULATED only — no real sponsor, payment, meal, or claim exists.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  root.PawMatchAgents = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const MANIFEST = {
    manifestVersion: "1.1.0",
    networkId: "pawmatch-agent-network",
    agents: [
      { id: "guide", name: "Guide Agent", capabilities: ["route-to-match", "route-to-sponsor", "explain-network", "explain-honesty-limits"] },
      { id: "match", name: "Match Agent", capabilities: ["score-twelve-sample-pets", "rank-top-three", "explain-match-reasons", "explain-match-warnings", "per-input-breakdown"] },
      { id: "sponsor", name: "Sponsor Agent", capabilities: ["check-60-percent-threshold", "explain-simulated-meal-eligibility", "refuse-real-payment-or-claim"] }
    ]
  };

  // 8 feature weights. The first six are the original PawMatch Fund weights;
  // kind (0.90) and alone-time (0.70) were added in v1.1.0 and the bias was
  // lowered by exactly their sum, so a perfect fit still scores 86.2%.
  const MODEL = { w: [2.2810, 1.9214, 1.4891, 1.3798, 0.4738, 0.5324, 0.90, 0.70], b: -7.8470 };
  const SPONSOR_THRESHOLD = 60;
  const FEATURE_KEYS = ["home", "activity", "kids", "budget", "time", "experience", "kind", "alone"];
  const FEATURE_LABELS = {
    home: "Home / Ghar", activity: "Energy / Activity", kids: "Kids / Bachay",
    budget: "Budget", time: "Daily time / Roz ka waqt", experience: "Experience / Tajurba",
    kind: "Cat or dog / Billi ya kutta", alone: "Alone time / Akela waqt"
  };

  const PETS = [
    { id: "milo", name: "Milo", kind: "Cat", trait: "calm, apartment-friendly", home: 0, energy: 0, kidSafe: 1, monthlyCost: 70, careHrs: 1, expNeed: 0, aloneTol: 6, mealRM: 2, emoji: "🐱" },
    { id: "bella", name: "Bella", kind: "Dog", trait: "playful, loves a yard", home: 2, energy: 2, kidSafe: 2, monthlyCost: 180, careHrs: 3, expNeed: 1, aloneTol: 4, mealRM: 5, emoji: "🐶" },
    { id: "kopi", name: "Kopi", kind: "Cat", trait: "gentle with children", home: 1, energy: 1, kidSafe: 2, monthlyCost: 90, careHrs: 1.5, expNeed: 0, aloneTol: 5, mealRM: 3, emoji: "🐱" },
    { id: "raja", name: "Raja", kind: "Dog", trait: "active hiking buddy", home: 2, energy: 2, kidSafe: 1, monthlyCost: 200, careHrs: 4, expNeed: 2, aloneTol: 3, mealRM: 6, emoji: "🐕" },
    { id: "siti", name: "Siti", kind: "Cat", trait: "quiet senior, lap cat", home: 0, energy: 0, kidSafe: 2, monthlyCost: 60, careHrs: 1, expNeed: 0, aloneTol: 7, mealRM: 2, emoji: "🐈" },
    { id: "ahboy", name: "Ah Boy", kind: "Dog", trait: "easy-going family dog", home: 1, energy: 1, kidSafe: 2, monthlyCost: 140, careHrs: 2.5, expNeed: 1, aloneTol: 4, mealRM: 4, emoji: "🐶" },
    { id: "luna", name: "Luna", kind: "Cat", trait: "shy rescue, blossoms slowly", home: 0, energy: 0, kidSafe: 1, monthlyCost: 80, careHrs: 1.25, expNeed: 1, aloneTol: 7, mealRM: 2, emoji: "🐱" },
    { id: "rocky", name: "Rocky", kind: "Dog", trait: "strong, loves training games", home: 2, energy: 2, kidSafe: 2, monthlyCost: 170, careHrs: 3.5, expNeed: 1, aloneTol: 4, mealRM: 5, emoji: "🐕" },
    { id: "mimi", name: "Mimi", kind: "Cat", trait: "social, follows you around", home: 1, energy: 1, kidSafe: 2, monthlyCost: 75, careHrs: 1, expNeed: 0, aloneTol: 6, mealRM: 2, emoji: "🐈" },
    { id: "bruno", name: "Bruno", kind: "Dog", trait: "calm senior, slow walks", home: 1, energy: 0, kidSafe: 2, monthlyCost: 150, careHrs: 2, expNeed: 1, aloneTol: 5, mealRM: 4, emoji: "🐶" },
    { id: "zara", name: "Zara", kind: "Cat", trait: "playful hunter, needs playtime", home: 0, energy: 2, kidSafe: 1, monthlyCost: 95, careHrs: 1.5, expNeed: 1, aloneTol: 5, mealRM: 3, emoji: "🐱" },
    { id: "tommy", name: "Tommy", kind: "Dog", trait: "small flat-friendly dog", home: 0, energy: 1, kidSafe: 2, monthlyCost: 120, careHrs: 2, expNeed: 0, aloneTol: 3, mealRM: 4, emoji: "🐶" }
  ];
  const PET_BY_ID = new Map(PETS.map(function (p) { return [p.id, p]; }));
  // Precomputed alphabetical rank keeps sort tie-breaks cheap and stable.
  PETS.slice().sort(function (a, b) { return a.name < b.name ? -1 : 1; })
    .forEach(function (p, i) { p._rank = i; });

  function clampNumber(value, lo, hi, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  }

  // Eight public inputs (names match agents.json). Short aliases from the
  // original PawMatch demo (act/exp/hrs/bud) are also accepted.
  // preferredKind: 0 = any, 1 = cat, 2 = dog. aloneHoursPerDay: hours the
  // pet would be home alone on a typical day.
  function clampInputs(input) {
    const u = input || {};
    return {
      home: clampNumber(u.home, 0, 2, 0),
      activity: clampNumber(u.activity !== undefined ? u.activity : u.act, 0, 2, 1),
      kids: clampNumber(u.kids, 0, 2, 0),
      experience: clampNumber(u.experience !== undefined ? u.experience : u.exp, 0, 2, 0),
      hoursPerDay: clampNumber(u.hoursPerDay !== undefined ? u.hoursPerDay : u.hrs, 0, 16, 3),
      budgetRMPerMonth: clampNumber(u.budgetRMPerMonth !== undefined ? u.budgetRMPerMonth : u.bud, 0, 2000, 150),
      preferredKind: Math.round(clampNumber(u.preferredKind !== undefined ? u.preferredKind : u.kind, 0, 2, 0)),
      aloneHoursPerDay: clampNumber(u.aloneHoursPerDay !== undefined ? u.aloneHoursPerDay : u.alone, 0, 16, 4)
    };
  }

  function fitFeatures(pet, user) {
    const wantKind = user.preferredKind === 1 ? "Cat" : user.preferredKind === 2 ? "Dog" : null;
    return [
      1 - Math.abs(pet.home - user.home) / 2,
      1 - Math.abs(pet.energy - user.activity) / 2,
      user.kids === 0 ? 1 : (pet.kidSafe >= user.kids ? 1 : 0.25),
      user.budgetRMPerMonth >= pet.monthlyCost ? 1 : Math.max(0, user.budgetRMPerMonth / Math.max(1, pet.monthlyCost)),
      user.hoursPerDay >= pet.careHrs ? 1 : Math.max(0, user.hoursPerDay / Math.max(0.1, pet.careHrs)),
      user.experience >= pet.expNeed ? 1 : 0.4,
      wantKind === null || wantKind === pet.kind ? 1 : 0.15,
      user.aloneHoursPerDay <= pet.aloneTol ? 1 : Math.max(0, pet.aloneTol / Math.max(0.1, user.aloneHoursPerDay))
    ];
  }

  function explain(pet, user, features) {
    const checks = [
      [features[0] >= 0.99, "your home type suits " + pet.name, "your home may be too small for this pet"],
      [features[1] >= 0.99, "energy levels match yours", "energy level differs a lot from yours"],
      [features[2] >= 0.99, user.kids === 0 ? "no kids constraint in your home" : "known to be gentle with kids", "not yet proven with young kids"],
      [features[3] >= 0.99,
        "RM" + pet.monthlyCost + "/month fits your RM" + user.budgetRMPerMonth + " budget",
        "RM" + pet.monthlyCost + "/month is RM" + (pet.monthlyCost - user.budgetRMPerMonth) + " above your RM" + user.budgetRMPerMonth + " budget"],
      [features[4] >= 0.99,
        "your " + user.hoursPerDay + "h/day covers the " + pet.careHrs + "h/day care needed",
        "needs " + pet.careHrs + "h/day care, you have " + user.hoursPerDay + "h/day"],
      [features[5] >= 0.99, "your experience fits this pet", "needs a more experienced owner"],
      [features[6] >= 0.99,
        user.preferredKind === 0 ? "you are open to a " + pet.kind.toLowerCase() : "matches your " + pet.kind.toLowerCase() + " preference",
        "you asked for a " + (user.preferredKind === 1 ? "cat" : "dog") + ", " + pet.name + " is a " + pet.kind.toLowerCase()],
      [features[7] >= 0.99,
        "comfortable alone for your " + user.aloneHoursPerDay + "h/day (tolerates " + pet.aloneTol + "h)",
        "only comfortable alone ~" + pet.aloneTol + "h, your day leaves " + user.aloneHoursPerDay + "h alone"]
    ];
    const reasons = [], warnings = [];
    checks.forEach(function (c) { (c[0] ? reasons : warnings).push(c[0] ? c[1] : c[2]); });
    const breakdown = FEATURE_KEYS.map(function (key, i) {
      return {
        key: key, label: FEATURE_LABELS[key],
        scorePercent: Math.round(features[i] * 100),
        status: features[i] >= 0.99 ? "good" : features[i] >= 0.5 ? "partial" : "weak"
      };
    });
    return { reasons: reasons, warnings: warnings, breakdown: breakdown };
  }

  function bandFor(percent) {
    return percent >= 75 ? "strong" : percent >= 60 ? "good" : percent >= 45 ? "borderline" : "weak";
  }

  // Score only (no feature array, no explanation strings) — matchPets
  // explains just the returned pets, which keeps ranking fast even with
  // more sample pets. Math mirrors fitFeatures exactly.
  function scoreOnly(pet, user) {
    const w = MODEL.w;
    const wantKind = user.preferredKind === 1 ? "Cat" : user.preferredKind === 2 ? "Dog" : null;
    let z = MODEL.b
      + w[0] * (1 - Math.abs(pet.home - user.home) / 2)
      + w[1] * (1 - Math.abs(pet.energy - user.activity) / 2)
      + w[2] * (user.kids === 0 ? 1 : (pet.kidSafe >= user.kids ? 1 : 0.25))
      + w[3] * (user.budgetRMPerMonth >= pet.monthlyCost ? 1 : Math.max(0, user.budgetRMPerMonth / Math.max(1, pet.monthlyCost)))
      + w[4] * (user.hoursPerDay >= pet.careHrs ? 1 : Math.max(0, user.hoursPerDay / Math.max(0.1, pet.careHrs)))
      + w[5] * (user.experience >= pet.expNeed ? 1 : 0.4)
      + w[6] * (wantKind === null || wantKind === pet.kind ? 1 : 0.15)
      + w[7] * (user.aloneHoursPerDay <= pet.aloneTol ? 1 : Math.max(0, pet.aloneTol / Math.max(0.1, user.aloneHoursPerDay)));
    return { pet: pet, percent: Math.round((100 / (1 + Math.exp(-z))) * 10) / 10 };
  }

  function present(scored, user) {
    const pet = scored.pet;
    const notes = explain(pet, user, fitFeatures(pet, user));
    const passed = notes.reasons.length;
    return {
      petId: pet.id, name: pet.name, kind: pet.kind, trait: pet.trait, emoji: pet.emoji,
      monthlyCostRM: pet.monthlyCost, careHrsPerDay: pet.careHrs, aloneToleranceHrs: pet.aloneTol,
      mealRM: pet.mealRM,
      compatibilityPercent: scored.percent,
      band: bandFor(scored.percent),
      checksPassed: passed, checksTotal: FEATURE_KEYS.length,
      summary: pet.name + " is a " + bandFor(scored.percent) + " fit: " + passed + " of " + FEATURE_KEYS.length +
        " checks pass" + (notes.warnings.length ? "; watch: " + notes.warnings[0] + "." : "."),
      reasons: notes.reasons, warnings: notes.warnings, breakdown: notes.breakdown
    };
  }

  function scorePet(pet, rawInput) {
    const user = clampInputs(rawInput);
    return present(scoreOnly(pet, user), user);
  }

  function matchPets(rawInput, limit) {
    const user = clampInputs(rawInput); // clamp once, not once per pet
    const n = limit === undefined ? 3 : Math.max(1, Math.min(PETS.length, Math.floor(limit) || 3));
    return PETS.map(function (pet) { return scoreOnly(pet, user); })
      .sort(function (a, b) { return b.percent - a.percent || a.pet._rank - b.pet._rank; })
      .slice(0, n)
      .map(function (scored) { return present(scored, user); });
  }

  function sponsorEligibility(petId, compatibilityPercent) {
    const pet = PET_BY_ID.get(String(petId || "").toLowerCase()) || null;
    const pct = clampNumber(compatibilityPercent, 0, 100, 0);
    const eligible = Boolean(pet) && pct >= SPONSOR_THRESHOLD;
    const gap = Math.round(Math.max(0, SPONSOR_THRESHOLD - pct) * 10) / 10;
    return {
      petId: pet ? pet.id : null,
      petName: pet ? pet.name : null,
      compatibilityPercent: Math.round(pct * 10) / 10,
      thresholdPercent: SPONSOR_THRESHOLD,
      gapPercent: gap,
      eligible: eligible,
      simulated: true,
      simulatedMealRM: eligible ? pet.mealRM : 0,
      reply: !pet
        ? "SIMULATED: I could not find that pet, so no simulated meal eligibility can be shown."
        : eligible
          ? "SIMULATED: " + pet.name + " is at " + pct.toFixed(1) + "% (60%+), so this demo shows a simulated RM" + pet.mealRM + " sponsor meal. No real sponsor, payment, meal, or claim exists."
          : "SIMULATED: " + pet.name + " is at " + pct.toFixed(1) + "%, " + gap.toFixed(1) + " points below the 60% threshold, so no simulated sponsor meal is eligible this time."
    };
  }

  const SPONSOR_RE = /sponsor|meal|khana|eligib|fund|paisa|payment|claim|60/;
  const MATCH_RE = new RegExp(
    "pet|cat|dog|billi|kutta|match|adopt|apartment|ghar|bach|kid|budget|alone|akela|senior|shy|" +
    PETS.map(function (p) { return p.name.toLowerCase(); }).join("|")
  );

  function guideRoute(message) {
    const text = String(message || "").toLowerCase();
    if (SPONSOR_RE.test(text)) {
      return { route: "sponsor", confidence: 0.9, reply: "Main aap ko Sponsor Agent ke paas bhej raha hoon. Yaad rahe: sponsor meal is demo mein SIMULATED hai — asal sponsor, payment ya claim nahi hai. (Routing you to the Sponsor Agent; the meal is simulated only.)" };
    }
    if (MATCH_RE.test(text)) {
      return { route: "match", confidence: 0.9, reply: "Main aap ko Match Agent ke paas bhej raha hoon — 8 inputs se 12 sample pets mein se top-3 wajah ke saath milenge. (Routing you to the Match Agent for a top-3 match with reasons.)" };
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
    FEATURE_KEYS: FEATURE_KEYS,
    clampInputs: clampInputs, scorePet: scorePet, matchPets: matchPets,
    sponsorEligibility: sponsorEligibility, guideRoute: guideRoute, handleMessage: handleMessage
  };
});
