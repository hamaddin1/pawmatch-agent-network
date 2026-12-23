"use strict";
const fs = require("fs");
const path = require("path");
const root = path.join(__dirname, "..");
const A = require(path.join(root, "runtime.js"));
const manifest = JSON.parse(fs.readFileSync(path.join(root, "agents.json"), "utf8"));
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const runtimeSrc = fs.readFileSync(path.join(root, "runtime.js"), "utf8");

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log("PASS " + name); }
  else { failed++; console.log("FAIL " + name); }
}
function eq(name, got, want) { check(name + " (got " + JSON.stringify(got) + ", want " + JSON.stringify(want) + ")", got === want); }

// --- agents.json manifest ---
eq("manifest network id", manifest.network.id, "pawmatch-agent-network");
eq("manifest agent count", manifest.agents.length, 3);
eq("manifest agent ids", manifest.agents.map(a => a.id).join(","), "guide,match,sponsor");
check("every agent has capabilities", manifest.agents.every(a => Array.isArray(a.capabilities) && a.capabilities.length >= 3));
eq("match agent declares 8 inputs", manifest.agents[1].inputs.length, 8);
eq("match input names", manifest.agents[1].inputs.map(i => i.name).join(","), "home,activity,kids,experience,hoursPerDay,budgetRMPerMonth,preferredKind,aloneHoursPerDay");
eq("sponsor threshold const is 60", manifest.agents[2].outputs.find(o => o.name === "thresholdPercent").const, 60);
check("execution: no server/account/fee/card/network",
  ["serverRequired","accountRequired","feeRequired","cardRequired","externalNetworkCalls","dataLeavesDevice"]
    .every(k => manifest.network.execution[k] === false));
check("manifest honesty says SIMULATED", /SIMULATED/.test(manifest.network.honesty.sponsorMeal));
check("runtime manifest ids match agents.json",
  A.MANIFEST.agents.map(a => a.id).join(",") === manifest.agents.map(a => a.id).join(","));
check("runtime capabilities match agents.json",
  A.MANIFEST.agents.every((a, i) => a.capabilities.join(",") === manifest.agents[i].capabilities.join(",")));

// --- pets & matching ---
eq("pet count", A.PETS.length, 12);
check("required pets present (Bella/Raja/Kopi/Milo)",
  ["bella","raja","kopi","milo"].every(id => A.PETS.some(p => p.id === id)));

const apartment = { home: 0, activity: 0, kids: 0, experience: 0, hoursPerDay: 3, budgetRMPerMonth: 150, preferredKind: 0, aloneHoursPerDay: 4 };
const yard = { home: 2, activity: 2, kids: 1, experience: 2, hoursPerDay: 5, budgetRMPerMonth: 250, preferredKind: 0, aloneHoursPerDay: 3 };
const weak = { home: 0, activity: 2, kids: 2, experience: 0, hoursPerDay: 0.5, budgetRMPerMonth: 30, preferredKind: 0, aloneHoursPerDay: 10 };

const topA = A.matchPets(apartment);
eq("match returns exactly top-3", topA.length, 3);
eq("apartment preset #1 is Milo", topA[0].name, "Milo");
eq("apartment preset #1 score", topA[0].compatibilityPercent, 86.2);
check("top-3 sorted descending", topA[0].compatibilityPercent >= topA[1].compatibilityPercent && topA[1].compatibilityPercent >= topA[2].compatibilityPercent);
check("every top-3 pet has >=1 reason", topA.every(p => p.reasons.length >= 1));
check("reasons+warnings cover all 8 inputs", topA.every(p => p.reasons.length + p.warnings.length === 8));
check("all 12 scores within 0-100", A.matchPets(apartment, 12).every(p => p.compatibilityPercent >= 0 && p.compatibilityPercent <= 100));

const topY = A.matchPets(yard);
eq("yard preset #1 is Bella", topY[0].name, "Bella");
eq("yard preset #1 score", topY[0].compatibilityPercent, 86.2);
check("yard top-2 both >=60 (Bella, Raja)", topY[0].compatibilityPercent >= 60 && topY[1].name === "Raja" && topY[1].compatibilityPercent >= 60);

const topW = A.matchPets(weak, 12);
check("weak preset: all 12 pets below 60", topW.every(p => p.compatibilityPercent < 60));
eq("weak preset best score", topW[0].compatibilityPercent, 26.7);

// --- sponsor (SIMULATED) ---
const s60 = A.sponsorEligibility("milo", 60);
check("exactly 60% is eligible", s60.eligible === true);
eq("60% Milo simulated meal RM", s60.simulatedMealRM, 2);
check("sponsor result flagged simulated", s60.simulated === true && /SIMULATED/.test(s60.reply));
const s599 = A.sponsorEligibility("milo", 59.9);
check("59.9% is NOT eligible", s599.eligible === false && s599.simulatedMealRM === 0);
check("unknown pet not eligible", A.sponsorEligibility("nope", 99).eligible === false);
check("percent clamped to 100", A.sponsorEligibility("raja", 500).compatibilityPercent === 100);

// --- guide routing ---
eq("guide routes pet request to match", A.guideRoute("Mujhe apartment ke liye billi chahiye").route, "match");
eq("guide routes sponsor question to sponsor", A.guideRoute("Sponsor meal kaise eligible hota hai?").route, "sponsor");
eq("guide keeps greeting at guide", A.guideRoute("Hello").route, "guide");
eq("guide routes English dog request to match", A.guideRoute("I want to adopt a dog").route, "match");
check("sponsor route warns SIMULATED", /SIMULATED/.test(A.guideRoute("sponsor meal").reply));

// --- handleMessage + input clamping ---
eq("handleMessage match agent", A.handleMessage("match", { inputs: apartment }).topThree.length, 3);
eq("handleMessage sponsor agent", A.handleMessage("sponsor", { petId: "bella", compatibilityPercent: 86.2 }).simulatedMealRM, 5);
eq("handleMessage unknown agent falls back to guide", A.handleMessage("zzz", {}).agent, "guide");
const clamped = A.clampInputs({ home: 99, activity: -5, kids: "x", experience: 2, hoursPerDay: 100, budgetRMPerMonth: -1 });
eq("clamp home to 2", clamped.home, 2);
eq("clamp activity to 0", clamped.activity, 0);
eq("clamp invalid kids to fallback 0", clamped.kids, 0);
eq("clamp hours to 16", clamped.hoursPerDay, 16);
eq("clamp budget to 0", clamped.budgetRMPerMonth, 0);
check("aliases act/exp/hrs/bud accepted", A.clampInputs({ act: 2, exp: 1, hrs: 4, bud: 200 }).budgetRMPerMonth === 200);

// --- index.html / runtime static checks ---
check("html loads runtime.js", html.includes('<script src="runtime.js">'));
check("html links agents.json", html.includes('href="agents.json"'));
check("html shows big SIMULATED banner", (html.match(/SIMULATED/g) || []).length >= 5 && html.includes('class="simulated"'));
["home","activity","kids","experience","hoursPerDay","budgetRMPerMonth","preferredKind","aloneHoursPerDay"].forEach(id =>
  check("html has input #" + id, html.includes('id="' + id + '"')));
["hero","agents","chat","match","sponsor","manifest"].forEach(s =>
  check("html screenshot section: " + s, html.includes('data-screenshot="' + s + '"')));
check("html screenshot query states present", ["shot", "match", "sponsor", "weak"].every(w => html.includes(w)));
check("html has no external http(s) resources", !/(src|href)="https?:\/\//.test(html));
check("runtime makes no network calls", !/fetch\(|XMLHttpRequest|WebSocket/.test(runtimeSrc));
check("html says no server/fee/card", /koi server, account, fee ya card nahi/.test(html));


// --- v1.1.0: 12 pets, 8 inputs, breakdown, speed, accessibility ---
check("new pets present (Luna/Rocky/Mimi/Bruno/Zara/Tommy)",
  ["luna","rocky","mimi","bruno","zara","tommy"].every(id => A.PETS.some(p => p.id === id)));
check("manifest lists 12 pets", manifest.agents[1].pets.length === 12);
check("pet ids unique", new Set(A.PETS.map(p => p.id)).size === 12);
check("every pet has alone tolerance", A.PETS.every(p => p.aloneTol > 0));
const catOnly = A.matchPets(Object.assign({}, apartment, { preferredKind: 1 }), 12);
check("cat preference: top-3 all cats", catOnly.slice(0, 3).every(p => p.kind === "Cat"));
check("cat preference penalises dogs", catOnly.find(p => p.petId === "tommy").compatibilityPercent <
  A.matchPets(apartment, 12).find(p => p.petId === "tommy").compatibilityPercent);
const dogOnly = A.matchPets(Object.assign({}, yard, { preferredKind: 2 }), 12);
check("dog preference: top-3 all dogs", dogOnly.slice(0, 3).every(p => p.kind === "Dog"));
check("alone time hurts low-tolerance pet (Raja)",
  A.scorePet(A.PETS.find(p => p.id === "raja"), Object.assign({}, yard, { aloneHoursPerDay: 10 })).compatibilityPercent <
  A.scorePet(A.PETS.find(p => p.id === "raja"), yard).compatibilityPercent);
check("breakdown has 8 entries", topA.every(p => p.breakdown.length === 8));
check("breakdown scores 0-100 with status", topA.every(p => p.breakdown.every(b =>
  b.scorePercent >= 0 && b.scorePercent <= 100 && ["good","partial","weak"].includes(b.status))));
eq("Milo apartment checks passed", topA[0].checksPassed, 8);
eq("Milo apartment band", topA[0].band, "strong");
check("summary mentions checks", /8 of 8 checks pass/.test(topA[0].summary));
check("reasons carry numbers (RM budget)", topA[0].reasons.some(r => /RM70\/month fits your RM150/.test(r)));
check("warnings carry numbers (weak preset)", topW[0].warnings.some(w => /RM\d+/.test(w)));
eq("sponsor gap at 43%", A.sponsorEligibility("kopi", 43).gapPercent, 17);
eq("sponsor gap at 86.2%", A.sponsorEligibility("bella", 86.2).gapPercent, 0);
check("sponsor reply states gap", /17\.0 points below/.test(A.sponsorEligibility("kopi", 43).reply));
eq("guide routes alone question to match", A.guideRoute("Pet akela kitni dair reh sakta hai?").route, "match");
eq("guide routes new pet name to match", A.guideRoute("Rocky kaisa hai?").route, "match");
eq("clamp preferredKind to 2", A.clampInputs({ preferredKind: 9 }).preferredKind, 2);
eq("clamp aloneHours to 16", A.clampInputs({ aloneHoursPerDay: 99 }).aloneHoursPerDay, 16);
check("old 6-input call still works (defaults)", A.matchPets({ home: 0, activity: 0, kids: 0, experience: 0, hoursPerDay: 3, budgetRMPerMonth: 150 })[0].name === "Milo");
check("html skip link", html.includes('class="skip"'));
check("html progressbar role", html.includes('role="progressbar"'));
check("html numeric inputmode", (html.match(/inputmode=/g) || []).length >= 3);
check("html reduced-motion support", html.includes("prefers-reduced-motion"));
check("html dark-mode support", html.includes("prefers-color-scheme:dark"));
check("html 48px tap targets", html.includes("min-height:48px"));
check("html lists 12 sample pets", html.includes("Luna, Rocky, Mimi, Bruno, Zara, Tommy"));
check("html cat preset", html.includes('data-preset="cat"'));
const t0 = Date.now();
for (let i = 0; i < 5000; i++) A.matchPets(apartment);
const matchMs = Date.now() - t0;
check("speed: 5000 matches (12 pets) under 500ms (took " + matchMs + "ms)", matchMs < 500);
const totalBytes = ["index.html","runtime.js","agents.json"].reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0);
check("page weight under 70KB incl. 2-language dictionary (is " + totalBytes + " bytes)", totalBytes < 70000);

// --- Kami audit 23 Dec 2026: data-save + multi-device share ---
check("persistence: inputs saved to localStorage", /localStorage\.setItem\(SAVE_KEY/.test(html));
check("persistence: saved inputs restored on load", /restoreInputs\(\);\s*applyLang/.test(html) && /runMatch\(\); runSponsor\(\); renderChat\(\);/.test(html));
check("persistence: clear saved data button", /clearBtn/.test(html) && /localStorage\.removeItem\(SAVE_KEY\)/.test(html));
check("multi-device: share link encodes inputs in hash", /#m=/.test(html) && /location\.hash\.match/.test(html));
check("honesty: saved-on-device note shown to user", /is device par save/.test(html));


// --- Language switch 23 Dec 2026: English default, pure Roman Urdu option ---
check("lang: switch buttons present (English/Roman Urdu)",
  html.includes('data-lang="en"') && html.includes('data-lang="ur"') && html.includes('class="lang-switch"'));
check("lang: default is English (html lang + pressed state)",
  html.includes('<html lang="en">') && /data-lang="en" aria-pressed="true"/.test(html) &&
  /data-lang="ur" aria-pressed="false"/.test(html));
check("lang: runtime default language is en", A.DEFAULT_LANGUAGE === "en" &&
  A.SUPPORTED_LANGUAGES.join(",") === "en,ur");
check("lang: choice saved on device", /localStorage\.setItem\(LANG_KEY, lang\)/.test(html) &&
  /localStorage\.getItem\(LANG_KEY\)/.test(html));
check("lang: share link carries language", /"#m=" \+ vals \+ "&l=" \+ lang/.test(html));
check("lang: share-link language parsed, old links without &l= still work",
  /location\.hash\.match\(\/\[&#\]l=\(en\|ur\)/.test(html) && /location\.hash\.match\(\/m=/.test(html));
check("lang: document lang switches en/ur-Latn", /documentElement\.lang = lang === "ur" \? "ur-Latn" : "en"/.test(html));
const urTop = A.matchPets(apartment, 3, "ur");
const enTop = A.matchPets(apartment, 3, "en");
eq("lang: ur top-1 same pet/score as en", urTop[0].name + urTop[0].compatibilityPercent,
   enTop[0].name + enTop[0].compatibilityPercent);
check("lang: ur reasons are Roman Urdu", urTop[0].reasons.some(r => /aap ka ghar/.test(r)) &&
  urTop.every(p => p.reasons.concat(p.warnings).every(r => !/your home|energy levels|fits your|checks pass/.test(r))));
check("lang: en reasons have no Roman Urdu", enTop.every(p =>
  p.reasons.concat(p.warnings).every(r => !/aap|ghantay|mahina|billi|kutta|bachay/.test(r))));
check("lang: ur summary/kind/trait localized", /mazboot fit hai/.test(urTop[0].summary) &&
  urTop[0].kindLabel === "Billi" && /pur-sukoon/.test(urTop[0].trait));
check("lang: en summary/kind/trait English", /strong fit/.test(enTop[0].summary) &&
  enTop[0].kindLabel === "Cat" && /calm/.test(enTop[0].trait));
check("lang: breakdown labels localized both ways",
  urTop[0].breakdown[0].label === "Ghar" && enTop[0].breakdown[0].label === "Home" &&
  urTop[0].breakdown[6].label === "Billi ya kutta" && enTop[0].breakdown[6].label === "Cat or dog");
const urWeak = A.matchPets(weak, 3, "ur");
check("lang: ur warnings localized with numbers", urWeak[0].warnings.length > 0 &&
  urWeak[0].warnings.every(w => !/your|needs a more|comfortable alone/.test(w)));
check("lang: sponsor reply ur SIMULATED + Roman Urdu",
  /SIMULATED/.test(A.sponsorEligibility("milo", 86.2, "ur").reply) &&
  /Asal sponsor, payment, khana ya claim maujood nahi/.test(A.sponsorEligibility("milo", 86.2, "ur").reply));
check("lang: sponsor reply en SIMULATED + English, no Roman Urdu",
  /No real sponsor, payment, meal, or claim exists/.test(A.sponsorEligibility("milo", 86.2, "en").reply) &&
  !/aap|maujood|khana/.test(A.sponsorEligibility("milo", 86.2, "en").reply));
check("lang: guide replies pure per language",
  /Routing you to the Match Agent/.test(A.guideRoute("I want a cat", "en").reply) &&
  !/bhej raha/.test(A.guideRoute("I want a cat", "en").reply) &&
  /Match Agent ke paas bhej raha hoon/.test(A.guideRoute("billi chahiye", "ur").reply) &&
  !/Routing you/.test(A.guideRoute("billi chahiye", "ur").reply));
check("lang: handleMessage passes lang through",
  /Sab se achha match/.test(A.handleMessage("match", { inputs: apartment, lang: "ur" }).reply) &&
  /Top match/.test(A.handleMessage("match", { inputs: apartment, lang: "en" }).reply) &&
  /SIMULATED/.test(A.handleMessage("sponsor", { petId: "milo", compatibilityPercent: 90, lang: "ur" }).reply));
check("lang: unknown language falls back to English",
  /strong fit/.test(A.matchPets(apartment, 1, "fr")[0].summary));
check("lang: static default UI is English (no mixed headings)",
  html.includes("1 · Three agents") && html.includes("2 · Talk to an agent") &&
  html.includes("Show top-3 matches") && !html.includes("Teen agents / Three agents") &&
  !html.includes("Wajah / Why") && !html.includes("Bhejen / Send"));
check("lang: ur dictionary covers headings/buttons/sponsor",
  html.includes("1 · Teen agents") && html.includes("Top-3 matches dikhayen") &&
  html.includes("Eligibility check karein (SIMULATED)") && html.includes("Share link copy karein"));


// --- Chat save 23 Dec 2026: device-only persistence, clear, XSS-safe ---
check("chat: history saved to localStorage under own key",
  /CHAT_KEY = "pawmatch_agent_chat_v1"/.test(html) && /localStorage\.setItem\(CHAT_KEY/.test(html));
check("chat: history restored on load (renderChat in applyLang/init path)",
  /var chatHistory = loadChat\(\);/.test(html) && /runMatch\(\); runSponsor\(\); renderChat\(\);/.test(html));
check("chat: language switch re-renders history, never wipes it",
  /function renderChat\(\)/.test(html) && !/resetChat/.test(html) &&
  /chatHistory\.forEach\(renderMsg\)/.test(html));
check("chat: welcome only when history empty (no duplicate welcome)",
  /if \(chatHistory\.length\) \{ chatHistory\.forEach\(renderMsg\); \}/.test(html) &&
  /else \{ renderMsg\(\{ who: "🧭 Guide Agent", text: t\(\)\.welcome/.test(html));
check("chat: Clear chat button both languages",
  html.includes('id="clearChatBtn"') && html.includes('clearChat: "Clear chat"') &&
  html.includes('clearChat: "Chat clear karein"'));
check("chat: clear removes only chat key, inputs/language untouched",
  /clearChatBtn"[\s\S]{0,200}localStorage\.removeItem\(CHAT_KEY\)/.test(html) &&
  !/clearChatBtn"[\s\S]{0,300}removeItem\(SAVE_KEY\)/.test(html) &&
  !/clearChatBtn"[\s\S]{0,300}removeItem\(LANG_KEY\)/.test(html));
check("chat: device-only note both languages",
  html.includes("Chat is saved only on this device (last 50 messages)") &&
  html.includes("Chat sirf is device par save hoti hai (aakhri 50 messages)"));
check("chat: size limits (50 messages, 1000 chars, input maxlength)",
  /CHAT_LIMIT = 50/.test(html) && /CHAT_TEXT_MAX = 1000/.test(html) &&
  html.includes('id="chatInput" maxlength="1000"') &&
  /chatHistory = chatHistory\.slice\(-CHAT_LIMIT\)/.test(html));
check("chat: storage failure guarded (quota retry then quiet, no crash)",
  /catch \(e\) \{[\s\S]{0,400}slice\(-Math\.ceil\(CHAT_LIMIT \/ 2\)\)[\s\S]{0,200}catch \(e2\) \{\}/.test(html) &&
  /function loadChat\(\) \{\s*try \{/.test(html));
check("chat: XSS-safe rendering (esc on who+text, cls whitelist)",
  /div\.innerHTML = "<b>" \+ esc\(m\.who\) \+ "<\/b>" \+ esc\(m\.text\)/.test(html) &&
  /cls: m\.cls === "user" \? "user" : "agent"/.test(html));

// Functional: run the real load/clean/save code against a stub store.
(function () {
  const block = html.slice(html.indexOf("function cleanChatEntry"), html.indexOf("function renderMsg"));
  const store = new Map();
  let failSet = false;
  const localStorage = {
    getItem: k => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => { if (failSet) throw new Error("quota"); store.set(k, String(v)); },
    removeItem: k => store.delete(k)
  };
  const CHAT_KEY = "pawmatch_agent_chat_v1", CHAT_LIMIT = 50, CHAT_TEXT_MAX = 1000;
  const api = new Function("localStorage", "CHAT_KEY", "CHAT_LIMIT", "CHAT_TEXT_MAX",
    block + "\nreturn { cleanChatEntry, loadChat, saveChat, get history() { return chatHistory; }, set history(v) { chatHistory = v; } };")
    (localStorage, CHAT_KEY, CHAT_LIMIT, CHAT_TEXT_MAX);

  store.set(CHAT_KEY, JSON.stringify([
    { who: "You", text: "<img src=x onerror=alert(1)>", cls: "user" },
    { who: "🧭 Guide Agent", text: "Hello", cls: "agent" },
    { who: 42, text: "bad" }, null, "junk",
    { who: "x".repeat(200), text: "y".repeat(5000), cls: "evil-class" }
  ]));
  const loaded = api.loadChat();
  eq("chat fn: invalid stored entries dropped", loaded.length, 3);
  check("chat fn: stored HTML kept as inert text for esc() rendering",
    loaded[0].text === "<img src=x onerror=alert(1)>");
  eq("chat fn: bogus cls coerced to agent", loaded[2].cls, "agent");
  check("chat fn: who/text capped on restore", loaded[2].who.length === 80 && loaded[2].text.length === 1000);

  store.set(CHAT_KEY, JSON.stringify(Array.from({ length: 80 }, (_, i) => ({ who: "You", text: "m" + i, cls: "user" }))));
  const capped = api.loadChat();
  check("chat fn: restore keeps only last 50", capped.length === 50 && capped[0].text === "m30" && capped[49].text === "m79");

  store.set(CHAT_KEY, "{not json");
  eq("chat fn: corrupt store loads as empty, no crash", api.loadChat().length, 0);
  store.set(CHAT_KEY, JSON.stringify({ not: "array" }));
  eq("chat fn: non-array store loads as empty", api.loadChat().length, 0);

  api.history = capped; api.saveChat();
  eq("chat fn: save round-trips 50 messages", JSON.parse(store.get(CHAT_KEY)).length, 50);
  failSet = true;
  let threw = false;
  try { api.saveChat(); } catch (e) { threw = true; }
  check("chat fn: storage quota failure does not throw", !threw && api.history.length === 25);
})();

console.log("\nQA RESULT: " + passed + " passed, " + failed + " failed, " + (passed + failed) + " total");
process.exit(failed ? 1 : 0);
