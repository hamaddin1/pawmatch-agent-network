/*
 * PawMatch Agent Network — browser runtime (v1.2.0).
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
    manifestVersion: "1.2.0",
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
  // UI language: "en" (default, pure English) or "ur" (pure Roman Urdu).
  // Anything else falls back to English so old callers keep working.
  function normLang(lang) { return lang === "ur" ? "ur" : "en"; }
  const FEATURE_LABELS = {
    en: { home: "Home", activity: "Energy", kids: "Kids", budget: "Budget",
      time: "Daily time", experience: "Experience", kind: "Cat or dog", alone: "Alone time" },
    ur: { home: "Ghar", activity: "Sargarmi", kids: "Bachay", budget: "Mahina budget",
      time: "Roz ka waqt", experience: "Tajurba", kind: "Billi ya kutta", alone: "Akela waqt" }
  };
  const KIND_UR = { Cat: "Billi", Dog: "Kutta" };
  const BAND_UR = { strong: "mazboot", good: "achha", borderline: "darmiyana", weak: "kamzor" };
  const TRAITS_UR = {
    milo: "pur-sukoon, apartment ke liye theek", bella: "khel-kood pasand, yard pasand hai",
    kopi: "bachon ke saath narm", raja: "sargarm, hiking ka saathi",
    siti: "khamosh buzurg, godi pasand billi", ahboy: "aaram-pasand khandani kutta",
    luna: "sharmili rescue, ahista ahista khulti hai", rocky: "mazboot, training games pasand hain",
    mimi: "milansar, peeche peeche phirti hai", bruno: "pur-sukoon buzurg, ahista sair",
    zara: "khel-kood wali shikari, khel ka waqt chahiye", tommy: "chhota, flat ke liye theek kutta"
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

  function explain(pet, user, features, lang) {
    const kindUr = (KIND_UR[pet.kind] || pet.kind).toLowerCase();
    const wantUr = user.preferredKind === 1 ? "billi" : "kutta";
    const checks = lang === "ur" ? [
      [features[0] >= 0.99, "aap ka ghar " + pet.name + " ke liye theek hai", "aap ka ghar is pet ke liye chhota ho sakta hai"],
      [features[1] >= 0.99, "sargarmi ki satah aap se milti hai", "sargarmi ki satah aap se bohat mukhtalif hai"],
      [features[2] >= 0.99, user.kids === 0 ? "ghar mein bachon wali koi pabandi nahi" : "bachon ke saath narm mashhoor hai", "chhotay bachon ke saath abhi aazmaya nahi gaya"],
      [features[3] >= 0.99,
        "RM" + pet.monthlyCost + "/mahina aap ke RM" + user.budgetRMPerMonth + " budget mein aata hai",
        "RM" + pet.monthlyCost + "/mahina aap ke RM" + user.budgetRMPerMonth + " budget se RM" + (pet.monthlyCost - user.budgetRMPerMonth) + " zyada hai"],
      [features[4] >= 0.99,
        "aap ke " + user.hoursPerDay + " ghantay/roz, darkaar " + pet.careHrs + " ghantay/roz dekh-bhaal ke liye kaafi hain",
        pet.careHrs + " ghantay/roz dekh-bhaal chahiye, aap ke paas " + user.hoursPerDay + " ghantay/roz hain"],
      [features[5] >= 0.99, "aap ka tajurba is pet ke liye kaafi hai", "zyada tajurbay walay malik ki zaroorat hai"],
      [features[6] >= 0.99,
        user.preferredKind === 0 ? "aap " + kindUr + " ke liye bhi tayyar hain" : "sirf " + kindUr + " wala sakht filter laga hai, is liye " + pet.name + " dikhaya gaya",
        "aap ne " + wantUr + " manga tha, " + pet.name + " " + kindUr + " hai"],
      [features[7] >= 0.99,
        "akela waqt aap ke " + user.aloneHoursPerDay + " ghantay/roz ke andar hai (bardasht " + pet.aloneTol + " ghantay)",
        "akela bardasht sirf ~" + pet.aloneTol + " ghantay hai, aap ka din " + user.aloneHoursPerDay + " ghantay akela hai"]
    ] : [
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
        user.preferredKind === 0 ? "you are open to a " + pet.kind.toLowerCase() : "shown because your " + pet.kind.toLowerCase() + "-only filter is on",
        "you asked for a " + (user.preferredKind === 1 ? "cat" : "dog") + ", " + pet.name + " is a " + pet.kind.toLowerCase()],
      [features[7] >= 0.99,
        "comfortable alone for your " + user.aloneHoursPerDay + "h/day (tolerates " + pet.aloneTol + "h)",
        "only comfortable alone ~" + pet.aloneTol + "h, your day leaves " + user.aloneHoursPerDay + "h alone"]
    ];
    const reasons = [], warnings = [];
    checks.forEach(function (c) { (c[0] ? reasons : warnings).push(c[0] ? c[1] : c[2]); });
    const breakdown = FEATURE_KEYS.map(function (key, i) {
      return {
        key: key, label: FEATURE_LABELS[lang][key],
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

  function present(scored, user, lang) {
    const pet = scored.pet;
    const notes = explain(pet, user, fitFeatures(pet, user), lang);
    const passed = notes.reasons.length;
    // Readiness gate: 0 daily hours, or alone >2h beyond tolerance, must
    // never read as "strong match". Score unchanged; label says not ready.
    const noTime = user.hoursPerDay <= 0;
    const tooAlone = user.aloneHoursPerDay > pet.aloneTol + 2;
    const gate = !(noTime || tooAlone) ? null : lang === "ur"
      ? "Abhi tayyar nahi: " + (noTime
          ? "aap ke paas roz 0 ghantay hain, " + pet.name + " ko " + pet.careHrs + " ghantay/roz dekh-bhaal chahiye."
          : pet.name + " roz " + user.aloneHoursPerDay + " ghantay akela rahega, bardasht sirf ~" + pet.aloneTol + " ghantay hai.")
        + " Score sirf model ka andaza hai — is routine ke saath adopt na karein."
      : "Not ready yet: " + (noTime
          ? "you have 0h/day to give, and " + pet.name + " needs " + pet.careHrs + "h/day care."
          : pet.name + " would be alone " + user.aloneHoursPerDay + "h/day, but only tolerates about " + pet.aloneTol + "h.")
        + " The score is only the model estimate — do not adopt with this routine.";
    if (gate) notes.warnings.unshift(gate);
    return {
      petId: pet.id, name: pet.name, kind: pet.kind,
      kindLabel: lang === "ur" ? (KIND_UR[pet.kind] || pet.kind) : pet.kind,
      trait: lang === "ur" ? (TRAITS_UR[pet.id] || pet.trait) : pet.trait, emoji: pet.emoji,
      monthlyCostRM: pet.monthlyCost, careHrsPerDay: pet.careHrs, aloneToleranceHrs: pet.aloneTol,
      mealRM: pet.mealRM,
      compatibilityPercent: scored.percent,
      band: bandFor(scored.percent),
      readiness: gate ? "not-ready" : "ready",
      effectiveBand: gate ? "not-ready" : bandFor(scored.percent),
      checksPassed: passed, checksTotal: FEATURE_KEYS.length,
      summary: gate
        ? gate + (lang === "ur" ? " (" + scored.percent.toFixed(1) + "% score ke bawajood abhi adopt karna theek nahi.)"
                                : " (Despite the " + scored.percent.toFixed(1) + "% score, adopting now would not be right.)")
        : lang === "ur"
        ? (notes.warnings.length
          ? pet.name + " ka score " + BAND_UR[bandFor(scored.percent)] + " hai (" + FEATURE_KEYS.length + " mein se " + passed +
            " check pass), lekin ek khayal bhi hai: " + notes.warnings[0] + "."
          : pet.name + " " + BAND_UR[bandFor(scored.percent)] + " fit hai: " + FEATURE_KEYS.length + " mein se " + passed + " check pass.")
        : (notes.warnings.length
          ? pet.name + " has a " + bandFor(scored.percent) + " score (" + passed + " of " + FEATURE_KEYS.length +
            " checks pass), but there is a watch-out: " + notes.warnings[0] + "."
          : pet.name + " is a " + bandFor(scored.percent) + " fit: " + passed + " of " + FEATURE_KEYS.length + " checks pass."),
      reasons: notes.reasons, warnings: notes.warnings, breakdown: notes.breakdown
    };
  }

  function scorePet(pet, rawInput, lang) {
    const user = clampInputs(rawInput);
    return present(scoreOnly(pet, user), user, normLang(lang));
  }

  function matchPets(rawInput, limit, lang) {
    lang = normLang(lang);
    const user = clampInputs(rawInput); // clamp once, not once per pet
    const n = limit === undefined ? 3 : Math.max(1, Math.min(PETS.length, Math.floor(limit) || 3));
    // Species choice is a HARD filter: Cat/Dog only that kind, Either mixes.
    const wantKind = user.preferredKind === 1 ? "Cat" : user.preferredKind === 2 ? "Dog" : null;
    const pool = wantKind ? PETS.filter(function (p) { return p.kind === wantKind; }) : PETS;
    return pool.map(function (pet) { return scoreOnly(pet, user); })
      .sort(function (a, b) { return b.percent - a.percent || a.pet._rank - b.pet._rank; })
      .slice(0, n)
      .map(function (scored) { return present(scored, user, lang); });
  }

  function sponsorEligibility(petId, compatibilityPercent, lang) {
    lang = normLang(lang);
    const pet = PET_BY_ID.get(String(petId || "").toLowerCase()) || null;
    const pctInvalid = compatibilityPercent === "" || compatibilityPercent === null ||
      compatibilityPercent === undefined || !Number.isFinite(Number(compatibilityPercent));
    const pct = pctInvalid ? 0 : clampNumber(compatibilityPercent, 0, 100, 0);
    const eligible = Boolean(pet) && pct >= SPONSOR_THRESHOLD;
    const gap = Math.round(Math.max(0, SPONSOR_THRESHOLD - pct) * 10) / 10;
    return {
      petId: pet ? pet.id : null,
      petName: pet ? pet.name : null,
      compatibilityPercent: Math.round(pct * 10) / 10,
      thresholdPercent: SPONSOR_THRESHOLD,
      gapPercent: gap,
      eligible: eligible,
      invalid: pctInvalid,
      simulated: true,
      simulatedMealRM: eligible ? pet.mealRM : 0,
      reply: pctInvalid
        ? (lang === "ur"
          ? "SIMULATED: % khana khali ya ghalat hai — 0 se 100 ke darmiyan number likhen, phir check karein. Khali ko 0% nahi mana gaya."
          : "SIMULATED: the % box is empty or invalid — enter a number from 0 to 100, then check. Empty was not treated as 0%.")
        : lang === "ur"
        ? (!pet
          ? "SIMULATED: ye pet nahi mila, is liye simulated meal eligibility nahi dikhayi ja sakti."
          : eligible
            ? "SIMULATED: " + pet.name + " " + pct.toFixed(1) + "% par hai (60%+), is liye ye demo RM" + pet.mealRM + " ka simulated sponsor meal dikhata hai. Asal sponsor, payment, khana ya claim maujood nahi."
            : "SIMULATED: " + pet.name + " " + pct.toFixed(1) + "% par hai; 60% tak pohanchne ke liye aur " + gap.toFixed(1) + " points chahiye, is liye is dafa simulated sponsor meal eligible nahi.")
        : (!pet
          ? "SIMULATED: I could not find that pet, so no simulated meal eligibility can be shown."
          : eligible
            ? "SIMULATED: " + pet.name + " is at " + pct.toFixed(1) + "% (60%+), so this demo shows a simulated RM" + pet.mealRM + " sponsor meal. No real sponsor, payment, meal, or claim exists."
            : "SIMULATED: " + pet.name + " is at " + pct.toFixed(1) + "%; it needs " + gap.toFixed(1) + " more points to reach 60%, so no simulated sponsor meal is eligible this time.")
    };
  }

  const SPONSOR_RE = /sponsor|meal|eligib|khana milega|claim kaise/;
  const MATCH_RE = new RegExp(
    "pet|cat|dog|billi|kutta|match|adopt|apartment|flat|yard|bach|kid|children|budget|senior|shy|chahiye|dhoond|gentle|narm|" +
    PETS.map(function (p) { return p.name.toLowerCase(); }).join("|")
  );

  // Guide detail parsing: only details stated clearly in the message are
  // applied. Anything not mentioned is never guessed — the UI keeps the
  // previous/default input and the reply says so plainly.
  const APPLIED_LABELS = {
    en: { home: ["home: apartment", "home: house", "home: house + yard"],
      activity: ["activity: calm", "activity: moderate", "activity: very active"],
      kids: ["kids: none", "kids: older kids", "kids: young kids"],
      experience: ["experience: first pet", "experience: some", "experience: experienced"],
      preferredKind: ["pet: either", "pet: cat", "pet: dog"] },
    ur: { home: ["ghar: apartment", "ghar: ghar", "ghar: ghar + yard"],
      activity: ["sargarmi: pur-sukoon", "sargarmi: darmiyani", "sargarmi: bohat sargarm"],
      kids: ["bachay: koi nahi", "bachay: baray bachay", "bachay: chhotay bachay"],
      experience: ["tajurba: pehla pet", "tajurba: kuch", "tajurba: tajurbay wala"],
      preferredKind: ["pet: dono theek", "pet: billi", "pet: kutta"] }
  };
  function negated(text, words) {
    const w = "(" + words + ")";
    return new RegExp("\\b" + w + "\\b[^.!?]{0,25}\\b(nahi|nahin)\\b").test(text) ||
      new RegExp("\\b(no|not|never|don't want|do not want|dont want)\\b[^.!?]{0,15}\\b" + w + "\\b").test(text);
  }
  function parseGuideDetails(message) {
    const text = String(message || "").toLowerCase();
    const out = {};
    const catNeg = negated(text, "cat|billi"), dogNeg = negated(text, "dog|kutta");
    const catPos = /\b(cat|billi)\b/.test(text) && !catNeg;
    const dogPos = /\b(dog|kutta)\b/.test(text) && !dogNeg;
    if (catPos && !dogPos) out.preferredKind = 1;
    else if (dogPos && !catPos) out.preferredKind = 2;
    else if (catNeg && !dogNeg) out.preferredKind = 2;
    else if (dogNeg && !catNeg) out.preferredKind = 1;
    if (/yard|bagh|sehan/.test(text)) out.home = 2;
    else if (/apartment|flat/.test(text)) out.home = 0;
    else if (/\bhouse\b|bara ghar|apna ghar/.test(text)) out.home = 1;
    if (/chhotay bach|chote bach|bachay chhotay|bachay chote|bache chhote|young kids|small kids|toddler|baby|nanhay|chhota bach|chhoti bach/.test(text)) out.kids = 2;
    else if (/baray bach|bade bach|bachay baray|bachay bade|older kids|big kids|teen/.test(text)) out.kids = 1;
    else if (/no kids|bachay nahi|bache nahi|kids nahi|bachon ke baghair/.test(text)) out.kids = 0;
    // Generic "kids/bachay" with no age: assume YOUNG kids (the stricter,
    // safer setting) and disclose it in the reply — never silently older.
    else if (/\bkids\b|\bchildren\b|bachay|bache|bachon/.test(text)) out.kids = 2;
    if (/first pet|pehla pet|no experience|tajurba nahi|experience nahi/.test(text)) out.experience = 0;
    else if (/experienced|tajurbay wala|tajurba hai|experience hai/.test(text)) out.experience = 2;
    else if (/some experience|kuch tajurba/.test(text)) out.experience = 1;
    if (/very active|bohat sargarm|energetic|hiking|dorna|running/.test(text)) out.activity = 2;
    else if (/moderate|darmiyani sargarmi/.test(text)) out.activity = 1;
    else if (/calm|gentle|narm|pur-sukoon|pur sukoon|shant|quiet|khamosh/.test(text)) out.activity = 0;
    let m = text.match(/budget[^0-9]{0,12}(\d{1,4})/) || text.match(/(\d{1,4})\s*(rm|ringgit|budget)/) ||
      text.match(/\brm\s*(\d{1,4})/);
    if (m) { const b = Number(m[1]); if (b >= 1 && b <= 2000) out.budgetRMPerMonth = b; }
    // Classify each stated number of hours by nearby words: near
    // alone/akela it is alone time, otherwise daily care time.
    const hourRe = /(\d+(?:\.\d+)?)\s*(?:hours?|ghantay|ghante|hrs?)/g;
    let hm;
    while ((hm = hourRe.exec(text)) !== null) {
      const clauseStart = Math.max(text.lastIndexOf(",", hm.index), text.lastIndexOf(";", hm.index)) + 1;
      let clauseEnd = text.indexOf(",", hm.index); if (clauseEnd < 0) clauseEnd = text.length;
      const near = text.slice(clauseStart, clauseEnd);
      const val = Number(hm[1]);
      if (!(val >= 0 && val <= 16)) continue;
      if (/alone|akela|akeli/.test(near)) { if (out.aloneHoursPerDay === undefined) out.aloneHoursPerDay = val; }
      else if (out.hoursPerDay === undefined) out.hoursPerDay = val;
    }
    if (out.aloneHoursPerDay === undefined) {
      m = text.match(/(?:alone|akela|akeli)[^0-9]{0,25}(\d+(?:\.\d+)?)/);
      if (m) { const a = Number(m[1]); if (a >= 0 && a <= 16) out.aloneHoursPerDay = a; }
    }
    return out;
  }
  function appliedLabels(parsed, lang) {
    return Object.keys(parsed).map(function (k) {
      if (k === "budgetRMPerMonth") return (lang === "ur" ? "budget: RM" : "budget: RM") + parsed[k] + (lang === "ur" ? "/mahina" : "/month");
      if (k === "hoursPerDay") return (lang === "ur" ? "roz ka waqt: " : "daily time: ") + parsed[k] + (lang === "ur" ? " ghantay" : "h");
      if (k === "aloneHoursPerDay") return (lang === "ur" ? "akela waqt: " : "alone time: ") + parsed[k] + (lang === "ur" ? " ghantay/roz" : "h/day");
      return APPLIED_LABELS[lang][k][parsed[k]];
    });
  }

  const DEFAULT_INPUTS = { home: 0, activity: 0, kids: 0, experience: 0,
    hoursPerDay: 3, budgetRMPerMonth: 150, preferredKind: 0, aloneHoursPerDay: 4 };
  function settingsLabels(u, lang) {
    const L = APPLIED_LABELS[lang];
    return [L.home[u.home], L.activity[u.activity], L.kids[u.kids], L.experience[u.experience],
      (lang === "ur" ? "roz ka waqt: " : "daily time: ") + u.hoursPerDay + (lang === "ur" ? " ghantay" : "h"),
      "budget: RM" + u.budgetRMPerMonth + (lang === "ur" ? "/mahina" : "/month"),
      L.preferredKind[u.preferredKind],
      (lang === "ur" ? "akela waqt: " : "alone time: ") + u.aloneHoursPerDay + (lang === "ur" ? " ghantay/roz" : "h/day")];
  }
  function guideRoute(message, lang, currentInputs) {
    lang = normLang(lang);
    const text = String(message || "").toLowerCase().trim();
    const ur = lang === "ur";
    if (!text) {
      return { route: "guide", confidence: 0, parsedInputs: {}, appliedKeys: [], detailsApplied: false,
        reply: ur ? "Message khali hai — kuch likhen, maslan: 'gentle dog chahiye, house, kids, budget 200' ya 'sponsor meal kya hai?'"
                  : "Your message is empty — write something, for example: 'gentle dog, house, kids, budget 200' or 'what is the sponsor meal?'" };
    }
    if (/honesty|limits|hadd|hadain|jhoot|dhoka|asal hai ya|real hai ya/.test(text)) {
      return { route: "guide", confidence: 0.95, parsedInputs: {}, appliedKeys: [], detailsApplied: false,
        reply: ur ? "Saaf hadain ye hain: pets sample hain, score compatibility ka andaza hai adoption ki guarantee nahi, sponsor meal SIMULATED hai — asal sponsor, paisa, khana ya claim nahi. Sab browser mein chalta hai, data device se bahar nahi jata. Adopt karne se pehle pet se milen aur shelter se baat karein."
                  : "The honesty limits are: the pets are samples, the score is a compatibility estimate not an adoption guarantee, and the sponsor meal is SIMULATED — no real sponsor, money, food, or claim. Everything runs in your browser and data never leaves your device. Meet the pet and talk to the shelter before adopting." };
    }
    if (/network|teen agent|three agent|agents kya|ye app kya|what is this|kaise kaam karta|how does (this|it) work/.test(text) &&
        !/sponsor|meal|eligib/.test(text)) {
      return { route: "guide", confidence: 0.95, parsedInputs: {}, appliedKeys: [], detailsApplied: false,
        reply: ur ? "Ye teen agents ka network hai: Guide aap ki baat samajh kar sahi agent ke paas bhejta hai aur details milein to inputs bhar deta hai, Match 8 inputs se 12 sample pets mein se top-3 wajah ke saath deta hai, Sponsor 60%+ par SIMULATED meal eligibility batata hai. Sab browser mein hai — server, account, fee ya card nahi."
                  : "This is a network of three agents: Guide understands your message, routes it, and fills in any details you state; Match ranks the top 3 of 12 sample pets from 8 inputs with reasons; Sponsor explains SIMULATED meal eligibility at 60%+. Everything is in your browser — no server, account, fee, or card." };
    }
    if (/(how long|kitni dair|kitne ghantay)[^.!?]{0,40}(alone|akela|akeli)|(alone|akela|akeli)[^.!?]{0,40}(kitni|how long|reh sakta|reh sakti|stay)/.test(text)) {
      const lo = Math.min.apply(null, PETS.map(p => p.aloneTol));
      const hi = Math.max.apply(null, PETS.map(p => p.aloneTol));
      return { route: "guide", confidence: 0.9, parsedInputs: {}, appliedKeys: [], detailsApplied: false,
        reply: ur ? "Har pet par munhasir hai. Is demo ke 12 sample pets ki akela bardasht " + lo + " se " + hi + " ghantay hai — billiyan aam tor par zyada dair theek rehti hain, chhotay ya buzurg pets ko kam akela chhorna chahiye, paani aur litter hamesha maujood ho. Apna akela waqt Match ke 8th input mein likhen to score usi hisab se banega."
                  : "It depends on the pet. The 12 sample pets here tolerate " + lo + " to " + hi + " hours alone — cats usually cope longer, young or senior pets should be left for less, and water and litter must always be available. Put your alone hours in Match input 8 and the score will account for it." };
    }
    const sponsorNeg = negated(text, "sponsor|meal");
    if (SPONSOR_RE.test(text) && !sponsorNeg) {
      return { route: "sponsor", confidence: 0.9, parsedInputs: {}, appliedKeys: [], detailsApplied: false, reply: ur ? "Main aap ko Sponsor Agent ke paas bhej raha hoon. Yaad rahe: is demo mein sponsor meal SIMULATED hai — asal sponsor, payment ya claim nahi hai." : "Routing you to the Sponsor Agent. Remember: the sponsor meal in this demo is SIMULATED — there is no real sponsor, payment, or claim." };
    }
    const parsed = parseGuideDetails(text);
    const keys = Object.keys(parsed);
    const kidsAssumed = parsed.kids === 2 &&
      !/chhotay bach|chote bach|bachay chhotay|bachay chote|bache chhote|young kids|small kids|toddler|baby|nanhay|chhota bach|chhoti bach/.test(text);
    const kidsNote = kidsAssumed
      ? (ur ? " Aap ne bachon ki umar nahi batayi, is liye ehtiyaat se 'chhotay bachay' laga diya hai — bachay baray hain to Match mein 'Baray bachay' chun kar dobara chalain."
            : " You did not say the kids' age, so I safely assumed 'young kids' — if they are older, choose 'Older kids' in Match and re-run.")
      : "";
    if (MATCH_RE.test(text) || keys.length) {
      const labels = appliedLabels(parsed, lang);
      // 3+ stated details = NEW full request (unmentioned reset to
      // defaults); 1-2 = small change (others kept). Reply always lists
      // all 8 current settings so nothing is kept unnoticed.
      const full = keys.length >= 3;
      const finalInputs = Object.assign({}, full ? DEFAULT_INPUTS : clampInputs(currentInputs || DEFAULT_INPUTS), parsed);
      const settings = settingsLabels(finalInputs, lang).join("; ");
      return { route: "match", confidence: 0.9, parsedInputs: parsed, appliedKeys: keys,
        appliedLabels: labels, detailsApplied: keys.length > 0, kidsAssumed: kidsAssumed,
        requestMode: keys.length ? (full ? "full" : "partial") : "none",
        resetToDefaults: full && keys.length > 0, finalInputs: keys.length ? finalInputs : null,
        currentSettings: settings,
        reply: keys.length
          ? (ur ? "Aap ke message se ye details apply kar di hain: " + labels.join("; ") + ". "
                  + (full ? "Ye nayi mukammal request lagti hai, is liye jo details nahi batayin woh purani settings ki jagah default par reset kar di hain."
                          : "Ye chhoti tabdeeli lagti hai, is liye baaki settings waisi hi rakhi hain.")
                  + " Ab current 8 settings ye hain: " + settings + ". Result par bharosa karne se pehle inhein check kar lein — ghalat ho to Match mein badal kar dobara chalain."
                : "I applied these details from your message: " + labels.join("; ") + ". "
                  + (full ? "This looks like a new full request, so anything you did not mention was reset to defaults instead of keeping your previous settings."
                          : "This looks like a small change, so your other settings were kept.")
                  + " Current 8 settings: " + settings + ". Check them before trusting the result — change anything wrong in Match and re-run.") + kidsNote
          : (ur ? "Aap ke message se saaf details (ghar, bachay, budget, billi/kutta) parh nahi sakin, is liye details apply nahi huin aur default setting par khud result nahi chalaya. Match panel khul raha hai — 8 inputs set karke 'Top-3 matches dikhayen' dabain."
                : "I could not safely read details (home, kids, budget, cat/dog) from that message, so no details were applied and I did not run a result on default settings. Opening Match — set the 8 inputs, then tap 'Show top-3 matches'.") };
    }
    return { route: "guide", confidence: 0.5, parsedInputs: {}, appliedKeys: [], detailsApplied: false, reply: ur ? "Main Guide Agent hoon. Pet dhoondna hai to details likhen, maslan 'gentle dog chahiye, house, kids, budget 200'; sponsor meal samajhna hai to 'sponsor' likhen. Sab kuch browser mein chalta hai — server, account, fee ya card nahi." : "I am the Guide Agent. For a pet, write your details, for example 'gentle dog, house, kids, budget 200'; for the sponsor meal, ask about 'sponsor'. Everything runs in your browser — no server, account, fee, or card." };
  }

  function handleMessage(agentId, payload) {
    const data = payload || {};
    if (agentId === "guide") return Object.assign({ agent: "guide" }, guideRoute(data.message, data.lang, data.currentInputs || data.inputs));
    if (agentId === "match") {
      const topThree = matchPets(data.inputs || data, 3, data.lang);
      return { agent: "match", topThree: topThree, reply: normLang(data.lang) === "ur" ? "Sab se achha match: " + topThree[0].name + " (" + topThree[0].compatibilityPercent.toFixed(1) + "% compatibility ka andaza)." : "Top match: " + topThree[0].name + " (" + topThree[0].compatibilityPercent.toFixed(1) + "% compatibility estimate)." };
    }
    if (agentId === "sponsor") return Object.assign({ agent: "sponsor" }, sponsorEligibility(data.petId, data.compatibilityPercent, data.lang));
    return { agent: "guide", route: "guide", confidence: 0, reply: normLang(data.lang) === "ur" ? "Ye agent maujood nahi. Maujood agents: guide, match, sponsor." : "Unknown agent. Available agents: guide, match, sponsor." };
  }

  return {
    MANIFEST: MANIFEST, MODEL: MODEL, PETS: PETS, SPONSOR_THRESHOLD: SPONSOR_THRESHOLD,
    FEATURE_KEYS: FEATURE_KEYS, SUPPORTED_LANGUAGES: ["en", "ur"], DEFAULT_LANGUAGE: "en",
    clampInputs: clampInputs, DEFAULT_INPUTS: DEFAULT_INPUTS, scorePet: scorePet, matchPets: matchPets,
    sponsorEligibility: sponsorEligibility, guideRoute: guideRoute, parseGuideDetails: parseGuideDetails, handleMessage: handleMessage
  };
});
