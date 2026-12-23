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
check("cat preference penalises a dog in single-pet score", A.scorePet(A.PETS.find(p => p.id === "tommy"),
  Object.assign({}, apartment, { preferredKind: 1 })).compatibilityPercent <
  A.scorePet(A.PETS.find(p => p.id === "tommy"), apartment).compatibilityPercent);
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
check("sponsor reply states gap plainly", /needs 17\.0 more points to reach 60%/.test(A.sponsorEligibility("kopi", 43).reply));
eq("guide answers alone question itself, no match run", A.guideRoute("Pet akela kitni dair reh sakta hai?").route, "guide");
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
check("page weight under 105KB incl. guide parsing + 2 languages + tabs + filter/gate (is " + totalBytes + " bytes)", totalBytes < 105000);

// --- Kami audit 23 Dec 2026: data-save + multi-device share ---
check("persistence: inputs saved to localStorage", /localStorage\.setItem\(SAVE_KEY/.test(html));
check("persistence: saved inputs restored on load, result only if saved/shared", /restoreInputs\(\);\s*applyLang/.test(html) && /if \(matchReady\) \{ if \(!runMatch\(\)\)/.test(html) && /renderChat\(\);/.test(html));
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
  /I applied these details/.test(A.guideRoute("I want a cat", "en").reply) &&
  !/bhej raha/.test(A.guideRoute("I want a cat", "en").reply) &&
  /details apply kar di hain/.test(A.guideRoute("billi chahiye", "ur").reply) &&
  !/I applied/.test(A.guideRoute("billi chahiye", "ur").reply));
check("lang: handleMessage passes lang through",
  /Sab se achha match/.test(A.handleMessage("match", { inputs: apartment, lang: "ur" }).reply) &&
  /Top match/.test(A.handleMessage("match", { inputs: apartment, lang: "en" }).reply) &&
  /SIMULATED/.test(A.handleMessage("sponsor", { petId: "milo", compatibilityPercent: 90, lang: "ur" }).reply));
check("lang: unknown language falls back to English",
  /strong fit/.test(A.matchPets(apartment, 1, "fr")[0].summary));
check("lang: static default UI is English (no mixed headings)",
  html.includes("Three agents") && html.includes("Talk to an agent") && !html.includes("1 · Three agents") &&
  html.includes("Show top-3 matches") && !html.includes("Teen agents / Three agents") &&
  !html.includes("Wajah / Why") && !html.includes("Bhejen / Send"));
check("lang: ur dictionary covers headings/buttons/sponsor",
  html.includes("Teen agents") && !html.includes("1 · Teen agents") && html.includes("Top-3 matches dikhayen") &&
  html.includes("Eligibility check karein (SIMULATED)") && html.includes("Share link copy karein"));


// --- Chat save 23 Dec 2026: device-only persistence, clear, XSS-safe ---
check("chat: history saved to localStorage under own key",
  /CHAT_KEY = "pawmatch_agent_chat_v1"/.test(html) && /localStorage\.setItem\(CHAT_KEY/.test(html));
check("chat: history restored on load (renderChat in applyLang/init path)",
  /var chatHistory = loadChat\(\);/.test(html) && /renderChat\(\);/.test(html) && !/runMatch\(\); runSponsor\(\);/.test(html));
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
  /div\.innerHTML = "<b>" \+ esc\(m\.who\) \+ "<\/b><span>" \+ esc\(m\.text\) \+ "<\/span>"/.test(html) &&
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


// --- Agent tabs 23 Dec 2026: one panel at a time under the cards ---
check("tabs: tablist container with label both languages",
  html.includes('id="agentCards" role="tablist"') && html.includes('agentsTabLabel: "Choose an agent"') &&
  html.includes('agentsTabLabel: "Agent chunein"'));
check("tabs: hint both languages (tap agent, only its panel opens)",
  html.includes("Tap an agent — only its panel opens below.") &&
  html.includes("Agent tap karein — sirf usi ka panel neeche khulega."));
check("tabs: Talk buttons are real tabs wired to panels",
  /role="tab" id="tab-' \+ a\.id \+ '" aria-controls="' \+ PANEL_IDS\[a\.id\]/.test(html) &&
  /aria-selected="' \+ \(a\.id === activePanel\)/.test(html) &&
  /tabindex="' \+ \(a\.id === activePanel \? 0 : -1\)/.test(html));
check("tabs: three tabpanels labelled by their tabs",
  html.includes('id="guidePanel" role="tabpanel" aria-labelledby="tab-guide"') &&
  html.includes('id="match" role="tabpanel" aria-labelledby="tab-match"') &&
  html.includes('id="sponsor" role="tabpanel" aria-labelledby="tab-sponsor"'));
check("tabs: default Guide panel open, Match/Sponsor hidden in markup",
  /id="guidePanel"[^>]*>/.test(html) && !/id="guidePanel"[^>]*hidden/.test(html) &&
  /id="match"[^>]*hidden>/.test(html) && /id="sponsor"[^>]*hidden>/.test(html) &&
  html.includes("[hidden]{display:none!important}"));
check("tabs: card click and Talk button both open that panel",
  /agent-card"\)\.forEach\(function \(card\) \{\s*card\.addEventListener\("click", function \(\) \{ openPanel\(card\.dataset\.agent, \{ scroll: true \}\); \}\);/.test(html) &&
  /pick-agent"\)\.forEach\(function \(b\) \{\s*b\.addEventListener\("click", function \(e\) \{ e\.stopPropagation\(\); openPanel\(b\.dataset\.agent, \{ scroll: true \}\); \}\);/.test(html));
check("tabs: keyboard arrows/Home/End with focus move (roving tabindex)",
  html.includes('e.key === "ArrowRight"') && html.includes('e.key === "ArrowLeft"') &&
  html.includes('e.key === "Home"') && html.includes('e.key === "End"') &&
  /openPanel\(n\);\s*var tab = document\.getElementById\("tab-" \+ n\); if \(tab\) tab\.focus\(\);/.test(html) &&
  /tab\.tabIndex = k === id \? 0 : -1/.test(html));
check("tabs: desktop 3 cards, phone stacked compact cards, big tap targets",
  html.includes("#agentCards{grid-template-columns:repeat(3,1fr)}") &&
  html.includes(".agent-card button{width:100%;min-height:52px}") &&
  /@media \(max-width:768px\)\{[\s\S]*?\.grid,#agentCards,#matchResults\{grid-template-columns:1fr\}/.test(html) &&
  html.includes(".agent-card p{display:none}"));
check("tabs: share link opens Match panel so result shows at once",
  /else if \(\/\[#&\]m=\/\.test\(location\.hash\)\) \{ openPanel\("match", \{ scroll: true \}\); \}/.test(html));
check("tabs: shot states open their panel, else saved panel restored",
  html.includes('else if (shot === "guide") { openPanel("guide"); }') &&
  html.includes('openPanel("sponsor", { scroll: true }); }') &&
  /else \{ openPanel\(savedPanel\(\)\); \}/.test(html));
check("tabs: Guide routing and sponsor-check switch panels, not scroll to hidden",
  html.includes('openPanel("match", { scroll: true });') &&
  html.includes('else if (r.route === "sponsor") openPanel("sponsor", { scroll: true });') &&
  /runSponsor\(\);\s*openPanel\("sponsor", \{ scroll: true \}\);/.test(html) &&
  html.includes('document.getElementById("startMatchLink")'));
check("tabs: language/chat/inputs/share machinery untouched",
  html.includes('data-lang="en"') && /localStorage\.setItem\(CHAT_KEY/.test(html) &&
  /localStorage\.setItem\(SAVE_KEY/.test(html) && /"#m=" \+ vals \+ "&l=" \+ lang/.test(html));
check("sponsor panel: intro + current-match status slot",
  html.includes('id="sponsorMatchStatus"') &&
  html.includes("Eligibility starts at 60% compatibility.") &&
  html.includes("Eligibility 60% compatibility se shuru hoti hai."));
check("sponsor panel: no-match message both languages (run Match first)",
  html.includes("No match yet — run the Match Agent first") &&
  html.includes("Abhi koi match nahi — pehle Match Agent chalayen") &&
  /if \(!matchReady \|\| !lastTop/.test(html));
check("sponsor panel: current top match status eligible/not, SIMULATED both languages",
  html.includes("SIMULATED meal eligibility: YES") && html.includes("SIMULATED meal eligibility: NO") &&
  html.includes("SIMULATED meal eligibility: HAAN") && html.includes("SIMULATED meal eligibility: NAHI") &&
  /var p = lastTop\[0\], ok = p\.compatibilityPercent >= 60;/.test(html));
check("sponsor panel: matchReady only from real match (submit/preset/restored/shared)",
  /matchReady = true; if \(runMatch\(\)\) saveInputs\(\);/.test(html) &&
  (html.match(/matchReady = true; return true;/g) || []).length === 2 &&
  /lastTop = top; lastRunInputs = JSON\.stringify\(inputsNow\); clearStale\(\);\s*renderSponsorStatus\(\);/.test(html));

// Functional: run the real openPanel/setActive code against a stub DOM.
(function () {
  const state = html.slice(html.indexOf("var PANEL_IDS"), html.indexOf("function t()"));
  const block = html.slice(html.indexOf("function setActive"), html.indexOf("// Chat history lives"));
  const els = {};
  ["guidePanel", "match", "sponsor", "tab-guide", "tab-match", "tab-sponsor"].forEach(id => {
    els[id] = { id, hidden: id !== "guidePanel", tabIndex: -1, attrs: {},
      setAttribute(k, v) { this.attrs[k] = v; } };
  });
  const cards = ["guide", "match", "sponsor"].map(id => ({
    dataset: { agent: id }, classes: new Set(),
    classList: { toggle(c, on) { on ? this._s.add(c) : this._s.delete(c); }, _s: new Set() }
  }));
  cards.forEach(c => { c.classList._s = c.classes; });
  const scrolled = [];
  const document = {
    getElementById: id => els[id] || null,
    querySelectorAll: sel => sel === ".agent-card" ? cards : []
  };
  const api = new Function("document", "scrollToId",
    state + block + "\nreturn { openPanel, get active() { return activePanel; } };")
    (document, id => scrolled.push(id));

  eq("tabs fn: default active panel is guide", api.active, "guide");
  eq("tabs fn: openPanel match returns match", api.openPanel("match", { scroll: true }), "match");
  check("tabs fn: only Match panel visible", els.match.hidden === false &&
    els.guidePanel.hidden === true && els.sponsor.hidden === true);
  check("tabs fn: aria-selected + roving tabindex follow panel",
    els["tab-match"].attrs["aria-selected"] === "true" && els["tab-match"].tabIndex === 0 &&
    els["tab-guide"].attrs["aria-selected"] === "false" && els["tab-guide"].tabIndex === -1 &&
    els["tab-sponsor"].tabIndex === -1);
  check("tabs fn: active outline only on Match card",
    cards[1].classes.has("active") && !cards[0].classes.has("active") && !cards[2].classes.has("active"));
  check("tabs fn: scrolls to opened panel", scrolled.join(",") === "match");
  api.openPanel("sponsor");
  check("tabs fn: only Sponsor panel visible after switch", els.sponsor.hidden === false &&
    els.match.hidden === true && els.guidePanel.hidden === true && api.active === "sponsor");
  eq("tabs fn: unknown panel falls back to guide", api.openPanel("nope"), "guide");
  check("tabs fn: fallback shows only Guide panel", els.guidePanel.hidden === false &&
    els.match.hidden === true && els.sponsor.hidden === true);
})();

// --- User report fixes 23 Dec 2026: guide parse, mobile, sponsor truth,
//     stale/validation, score ceiling, full Roman Urdu, polish ---
const reportGuide = A.guideRoute("gentle dog chahiye, house, kids, budget 200", "en");
eq("report: guide routes detailed dog request to match", reportGuide.route, "match");
check("report: guide parses dog/house/kids/budget/calm from message",
  reportGuide.parsedInputs.preferredKind === 2 && reportGuide.parsedInputs.home === 1 &&
  reportGuide.parsedInputs.kids === 2 && reportGuide.parsedInputs.budgetRMPerMonth === 200 &&
  reportGuide.parsedInputs.activity === 0 && reportGuide.detailsApplied === true);
check("report: guide reply lists what was applied + full request resets unmentioned",
  /pet: dog/.test(reportGuide.reply) && /budget: RM200\/month/.test(reportGuide.reply) &&
  /new full request/.test(reportGuide.reply) && /reset to defaults/.test(reportGuide.reply) &&
  /Current 8 settings:/.test(reportGuide.reply));
check("report: parsed details change result away from default cats",
  A.matchPets(Object.assign({}, apartment, reportGuide.parsedInputs), 3)[0].kind === "Dog");
const noDetails = A.guideRoute("mujhe pet chahiye", "ur");
check("report: no readable details -> says not applied, no default result claim",
  noDetails.route === "match" && noDetails.detailsApplied === false &&
  /details apply nahi huin/.test(noDetails.reply) && /default setting par khud result nahi chalaya/.test(noDetails.reply));
check("report: negation honesty request stays at Guide, never Sponsor",
  A.guideRoute("Cat NAHI chahiye, sponsor meal bhi NAHI, sirf honesty limits batao", "ur").route === "guide" &&
  /Saaf hadain/.test(A.guideRoute("Cat NAHI chahiye, sponsor meal bhi NAHI, sirf honesty limits batao", "ur").reply));
check("report: network question gets explain-network answer",
  A.guideRoute("Ye network kya hai?", "ur").route === "guide" &&
  /teen agents ka network/.test(A.guideRoute("Ye network kya hai?", "ur").reply) &&
  /network of three agents/.test(A.guideRoute("Hello, what is this network?", "en").reply));
check("report: alone question answered with tolerance range, no match",
  A.guideRoute("How long can a pet stay alone?", "en").route === "guide" &&
  /3 to 7 hours alone/.test(A.guideRoute("How long can a pet stay alone?", "en").reply));
check("report: empty guide message gets a hint both languages",
  /message is empty/.test(A.guideRoute("", "en").reply) && /Message khali hai/.test(A.guideRoute("  ", "ur").reply) &&
  html.includes('id="chatError"') && html.includes("chatEmpty:"));
check("report: cat negated -> dog, dog negated + billi -> cat",
  A.parseGuideDetails("cat nahi chahiye").preferredKind === 2 &&
  A.parseGuideDetails("dog nahi, billi chahiye").preferredKind === 1);
check("report: daily hours and alone hours parsed separately",
  (() => { const d = A.parseGuideDetails("roz 2 ghantay de sakta hoon, akela 6 ghantay");
    return d.hoursPerDay === 2 && d.aloneHoursPerDay === 6; })());
check("report: unstated details are not guessed",
  Object.keys(A.parseGuideDetails("billi chahiye")).join(",") === "preferredKind" &&
  A.parseGuideDetails("budget 99999").budgetRMPerMonth === undefined);
check("report: UI applies Guide finalInputs then runs match",
  /r\.detailsApplied && \(r\.finalInputs \|\| r\.parsedInputs\)/.test(html) &&
  /el\.value = applyInputs\[k\]/.test(html) &&
  /guideNoDetailsNote/.test(html));
check("report: fresh load runs no default result and no phantom sponsor result",
  /else renderNoResult\(\);/.test(html) && /if \(manualChecked\) runSponsor\(\);/.test(html) &&
  /else document\.getElementById\("sponsorResult"\)\.innerHTML = "";/.test(html) &&
  html.includes("No result yet") && html.includes("Abhi koi result nahi"));
check("report: phone result cards + inputs one column (mobilecss)",
  /@media \(max-width:768px\)\{[\s\S]*?\.form-grid\{grid-template-columns:1fr;gap:12px\}/.test(html) &&
  !html.includes(".form-grid{grid-template-columns:repeat(2,1fr)}"));
check("report: phone agent cards stacked compact (blurb/badges hidden, big targets)",
  html.includes(".agent-card p{display:none}") &&
  html.includes(".agent-card button{width:100%;min-height:52px}"));
check("report: sponsor manual checker labelled hypothetical both languages",
  html.includes("Manual hypothetical check") && html.includes("Farzi / manual check") &&
  html.includes("not your match result") && html.includes("asal match result nahi hai") &&
  html.includes("manualResult:"));
check("report: sponsor empty % is invalid, never silent 0.0 not-eligible",
  A.sponsorEligibility("milo", "", "en").invalid === true &&
  /not treated as 0%/.test(A.sponsorEligibility("milo", "", "en").reply) &&
  /0% nahi mana gaya/.test(A.sponsorEligibility("milo", "", "ur").reply) &&
  html.includes('id="sponsorError"') && /String\(raw\)\.trim\(\) === ""/.test(html));
check("report: sponsor stale status replaces old eligible truth",
  html.includes("sponsorStatusStale:") && /if \(resultStale && matchReady/.test(html) &&
  html.includes("result is outdated") && html.includes("woh result purana hai"));
check("report: stale result warning + share paused until re-run",
  html.includes('id="staleNote"') && /resultStale = true; showStale\(\);/.test(html) &&
  /document\.getElementById\("shareBtn"\)\.disabled = true/.test(html) &&
  /if \(!matchReady \|\| resultStale \|\| validateInputs\(\)\.length\)/.test(html) &&
  html.includes("Share is paused") && html.includes("Share band hai"));
check("report: empty/RM0 budget and empty hours are errors, not silent 0",
  /num\("budgetRMPerMonth", 1, 2000, t\(\)\.errBudget\)/.test(html) &&
  /num\("hoursPerDay", 0, 16, t\(\)\.errHours\)/.test(html) &&
  /num\("aloneHoursPerDay", 0, 16, t\(\)\.errAlone\)/.test(html) &&
  html.includes('id="budgetRMPerMonth" type="number" inputmode="numeric" min="1"') &&
  html.includes("empty or RM0 does not produce a result") &&
  html.includes("khali ya RM0 par result nahi banta"));
check("report: score ceiling 86.2 and alphabetical tie-break explained both languages",
  html.includes("perfect 8/8 fit scores about 86.2%") &&
  html.includes("perfect 8/8 fit par bhi takreeban 86.2%") &&
  html.includes("listed alphabetically by name") && html.includes("alphabetical order") &&
  topA[0].name === "Milo" && topA[1].name === "Siti" &&
  topA[0].compatibilityPercent === topA[1].compatibilityPercent);
check("report: strong score with warning says watch-out, not plain strong fit",
  /strong score \(7 of 8 checks pass\), but there is a watch-out/.test(topA[2].summary) &&
  /score mazboot hai \(8 mein se 7 check pass\), lekin ek khayal bhi hai/.test(A.matchPets(apartment, 3, "ur")[2].summary));
check("report: Roman Urdu sponsor/result labels complete (no missing keys)",
  html.includes("Eligibility 60% compatibility se shuru hoti hai") &&
  html.includes("SIMULATED — NAKLI / DEMO") && html.includes("farzi khana RM") &&
  A.matchPets(apartment, 1, "ur")[0].breakdown[3].label === "Mahina budget" &&
  !html.includes('sponsorIntro: "Eligibility starts at 60% compatibility. Your current top match status is below; you can also test any pet and % manually.",\n      sponsorStatusNone: "Abhi'));
check("report: language choice survives refresh (saved + cookie + URL override stripped)",
  /localStorage\.setItem\(LANG_KEY, lang\)/.test(html) &&
  /document\.cookie = LANG_KEY/.test(html) &&
  /url\.searchParams\.delete\("lang"\)/.test(html) &&
  /history\.replaceState/.test(html));
check("report: section-number confusion removed both languages",
  !/agentsH: "[0-9] ·/.test(html) && !/chatH: "[0-9] ·/.test(html) &&
  !/matchH: "[0-9] ·/.test(html) && !/sponsorH: "[0-9] ·/.test(html) &&
  !/manifestH: "[0-9] ·/.test(html));
check("report: plain capability words on cards/table, ids only in agents.json",
  !html.includes("route-to-match") && !html.includes("explain-honesty-limits") &&
  html.includes("Routes to Match") && html.includes("Match ke paas bhejta hai") &&
  manifest.agents[0].capabilities.includes("route-to-match"));
check("report: Talk buttons have distinct accessible names per agent",
  /aria-label="' \+ esc\(talkLabel\)/.test(html) &&
  /"Talk to " \+ a\.name/.test(html) && /a\.name \+ " se baat karein"/.test(html));
check("report: no button inside a link",
  !/<a[^>]*>\s*<button/.test(html) && html.includes('<a class="btn" href="agents.json"'));
check("report: orange button contrast darkened (white on #b34714 = 5.49:1)",
  html.includes("--brand:#b34714;--onbrand:#fff;") && html.includes("color:var(--onbrand)"));
check("report: chat user text wrapped in span (visible after restore)",
  html.includes('"<b>" + esc(m.who) + "</b><span>" + esc(m.text) + "</span>"'));


// --- budget stepMismatch bug (screenshot: RM150 rejected, nearest 141/151) ---
function numericInput(id) {
  const m = html.match(new RegExp('<input id="' + id + '"[^>]*>'));
  if (!m) return null;
  const attr = n => { const a = m[0].match(new RegExp(n + '="([^"]*)"')); return a ? a[1] : null; };
  return { min: Number(attr("min")), max: Number(attr("max")), step: attr("step"), value: Number(attr("value")) };
}
function stepMismatch(inp, v) {
  if (inp.step === "any") return false;
  const step = Number(inp.step);
  const q = (v - inp.min) / step;
  return Math.abs(q - Math.round(q)) > 1e-9;
}
const numInputs = ["hoursPerDay", "budgetRMPerMonth", "aloneHoursPerDay", "sponsorPct"].map(numericInput);
check("budgetfix: all 4 numeric inputs found with min/max/step/value",
  numInputs.every(i => i && isFinite(i.min) && isFinite(i.max) && i.step !== null && isFinite(i.value)));
check("budgetfix: budget step is 1 (not 10), min 1 max 2000",
  numericInput("budgetRMPerMonth").step === "1" &&
  numericInput("budgetRMPerMonth").min === 1 && numericInput("budgetRMPerMonth").max === 2000);
check("budgetfix: RM150 and RM200 valid, no stepMismatch (screenshot bug)",
  !stepMismatch(numericInput("budgetRMPerMonth"), 150) &&
  !stepMismatch(numericInput("budgetRMPerMonth"), 200) &&
  !stepMismatch(numericInput("budgetRMPerMonth"), 1) &&
  !stepMismatch(numericInput("budgetRMPerMonth"), 2000));
check("budgetfix: every default value has no stepMismatch",
  numInputs.every(i => !stepMismatch(i, i.value)));
check("budgetfix: every preset numeric value has no stepMismatch",
  [apartment, yard, weak,
   { hoursPerDay: 3, budgetRMPerMonth: 150, aloneHoursPerDay: 4 }]
    .every(pr => !stepMismatch(numericInput("hoursPerDay"), pr.hoursPerDay) &&
      !stepMismatch(numericInput("budgetRMPerMonth"), pr.budgetRMPerMonth) &&
      !stepMismatch(numericInput("aloneHoursPerDay"), pr.aloneHoursPerDay)));
check("budgetfix: Guide-parsed budget 200 and common integers valid",
  A.parseGuideDetails("gentle dog chahiye, house, kids, budget 200").budgetRMPerMonth === 200 &&
  [30, 80, 100, 150, 200, 250, 500, 1000].every(v => !stepMismatch(numericInput("budgetRMPerMonth"), v)));
check("budgetfix: hours/alone accept integers and decimals (step any)",
  numericInput("hoursPerDay").step === "any" && numericInput("aloneHoursPerDay").step === "any" &&
  [0, 1, 2.3, 3, 4.5, 16].every(v => !stepMismatch(numericInput("hoursPerDay"), v) &&
    !stepMismatch(numericInput("aloneHoursPerDay"), v)));
check("budgetfix: sponsor % accepts 0/59.9/60/86.2/100 (step any)",
  numericInput("sponsorPct").step === "any" &&
  [0, 59.9, 59.95, 60, 86.2, 100].every(v => !stepMismatch(numericInput("sponsorPct"), v)));
check("budgetfix: forms novalidate so browser popup never blocks translated errors",
  html.includes('<form id="matchForm" novalidate>') &&
  html.includes('<form id="sponsorForm" novalidate>') &&
  html.includes('<form id="chatForm" class="row" novalidate>'));
check("budgetfix: own validation still rejects empty/RM0/negative/too-big",
  /num\("budgetRMPerMonth", 1, 2000, t\(\)\.errBudget\)/.test(html) &&
  /String\(raw\)\.trim\(\) === "" \|\| !isFinite\(n\) \|\| n < lo \|\| n > hi/.test(html) &&
  /Number\(raw\) < 0 \|\| Number\(raw\) > 100/.test(html));



// --- small leftover fixes: version, kids assumption, examples, panel
//     persistence, distinct Talk buttons ---
check("smallfix: UI badge v1.2.2 both languages + static, no old badge",
  html.includes("browser-local demo · v1.2.2") && html.includes("browser ke andar demo · v1.2.2") &&
  !html.includes("v1.2.1") && !html.includes("v1.1"));
check("smallfix: manifest version 1.2.0 consistent agents.json + runtime",
  manifest.manifestVersion === "1.2.0" && A.MANIFEST.manifestVersion === "1.2.0" &&
  runtimeSrc.includes("browser runtime (v1.2.0)"));
check("smallfix: generic kids -> conservative young kids + disclosure EN",
  reportGuide.kidsAssumed === true && /kids: young kids/.test(reportGuide.reply) &&
  /safely assumed 'young kids'/.test(reportGuide.reply) && /Older kids/.test(reportGuide.reply));
const kidsUr = A.guideRoute("gentle dog chahiye, house, kids, budget 200", "ur");
check("smallfix: generic kids disclosure Roman Urdu exactly once",
  kidsUr.parsedInputs.kids === 2 && kidsUr.kidsAssumed === true &&
  (kidsUr.reply.match(/ehtiyaat se 'chhotay bachay'/g) || []).length === 1 &&
  /Baray bachay/.test(kidsUr.reply));
check("smallfix: explicit young/older kids parse both languages, no assumption",
  A.parseGuideDetails("young kids, dog").kids === 2 &&
  A.parseGuideDetails("bachay chhotay hain, dog").kids === 2 &&
  A.parseGuideDetails("chhotay bachay hain").kids === 2 &&
  A.parseGuideDetails("older kids, dog").kids === 1 &&
  A.parseGuideDetails("bachay baray hain").kids === 1 &&
  A.parseGuideDetails("baray bachay hain").kids === 1 &&
  A.guideRoute("young kids, house, dog", "en").kidsAssumed === false &&
  A.guideRoute("older kids, house, dog", "en").kidsAssumed === false &&
  A.parseGuideDetails("no kids, dog").kids === 0);
check("smallfix: example buttons carry data-quick ids",
  [1,2,3,4].every(i => html.includes('data-quick="quick' + i + '"')));
check("smallfix: cat example resets ALL inputs to full scenario then notes it",
  /btn\.dataset\.quick === "quick1"/.test(html) &&
  /inputIds\.forEach\(function \(id\) \{ document\.getElementById\(id\)\.value = presets\.cat\[id\]; \}\);\s*saveInputs\(\);\s*sendToGuide\(btn\.textContent, t\(\)\.exampleCatNote\);/.test(html) &&
  html.includes("previous settings were replaced: apartment") &&
  html.includes("purani settings badal gayin: apartment"));
check("smallfix: question examples change no settings and say so in chat",
  /sendToGuide\(btn\.textContent, t\(\)\.exampleQuestionNote\);/.test(html) &&
  html.includes("your Match settings were not changed") &&
  html.includes("Match settings change nahi huin") &&
  /if \(exampleNote\) addMsg/.test(html));
check("smallfix: panel saved on open, restored on load, overrides first",
  /localStorage\.setItem\(PANEL_KEY, id\)/.test(html) &&
  /function savedPanel\(\)/.test(html) &&
  html.indexOf('else if (shot === "guide")') < html.indexOf("openPanel(savedPanel())") &&
  html.indexOf("/[#&]m=/") < html.indexOf("openPanel(savedPanel())") &&
  html.indexOf('location.hash === "#sponsor"') < html.indexOf("openPanel(savedPanel())"));
// Functional: panel choice survives a simulated refresh (shared storage).
(function () {
  const state = html.slice(html.indexOf("var PANEL_IDS"), html.indexOf("function t()"));
  const block = html.slice(html.indexOf("function setActive"), html.indexOf("// Chat history lives"));
  const store = {};
  const localStorage = {
    getItem: k => (k in store ? store[k] : null),
    setItem: (k, v) => { store[k] = String(v); }
  };
  function boot() {
    const els = {};
    ["guidePanel", "match", "sponsor", "tab-guide", "tab-match", "tab-sponsor"].forEach(id => {
      els[id] = { id, hidden: id !== "guidePanel", tabIndex: -1, attrs: {},
        setAttribute(k, v) { this.attrs[k] = v; } };
    });
    const document = { getElementById: id => els[id] || null, querySelectorAll: () => [] };
    const api = new Function("document", "scrollToId", "localStorage",
      state + block + "\nreturn { openPanel, savedPanel, get active() { return activePanel; } };")
      (document, () => {}, localStorage);
    return { api, els };
  }
  const first = boot();
  eq("smallfix fn: fresh visit defaults to guide panel", first.api.savedPanel(), "guide");
  first.api.openPanel("sponsor");
  const second = boot(); // refresh: same storage, new page
  eq("smallfix fn: refresh restores sponsor panel", second.api.savedPanel(), "sponsor");
  second.api.openPanel(second.api.savedPanel());
  check("smallfix fn: restored panel is the only visible one",
    second.els.sponsor.hidden === false && second.els.guidePanel.hidden === true &&
    second.els.match.hidden === true && second.api.active === "sponsor");
  store["pawmatch_agent_panel_v1"] = "bogus";
  eq("smallfix fn: tampered saved panel falls back to guide", boot().api.savedPanel(), "guide");
})();
check("smallfix: Talk buttons visible text distinct per agent both languages",
  /esc\(talkLabel\) \+ '<\/button>/.test(html) && !html.includes("talkToAgent") &&
  /"Talk to " \+ a\.name/.test(html) && /a\.name \+ " se baat karein"/.test(html) &&
  /aria-label="' \+ esc\(talkLabel\)/.test(html));

// --- smallfix2: hard species filter, dynamic score note, readiness gate,
//     Guide full-vs-partial requests, chat language note ---
const dogScenario = { home: 1, activity: 0, kids: 2, experience: 0, hoursPerDay: 3, budgetRMPerMonth: 200, preferredKind: 2, aloneHoursPerDay: 4 };
check("filter: Dog top-3 are dogs only (no cat at #3)", A.matchPets(dogScenario).every(p => p.kind === "Dog"));
check("filter: Cat top-3 are cats only", A.matchPets(Object.assign({}, dogScenario, { preferredKind: 1 })).every(p => p.kind === "Cat"));
check("filter: Cat/Dog pools are the 6 of that kind, Either pool is all 12 mixed",
  catOnly.length === 6 && catOnly.every(p => p.kind === "Cat") &&
  dogOnly.length === 6 && dogOnly.every(p => p.kind === "Dog") &&
  A.matchPets(apartment, 12).length === 12 &&
  new Set(A.matchPets(apartment, 12).map(p => p.kind)).size === 2);
check("filter: explanation says hard filter on, both languages",
  A.matchPets(dogScenario)[0].reasons.some(r => /dog-only filter is on/.test(r)) &&
  A.matchPets(dogScenario, 3, "ur")[0].reasons.some(r => /sirf kutta wala sakht filter/.test(r)) &&
  A.matchPets(Object.assign({}, dogScenario, { preferredKind: 1 }), 3, "ur")[0].reasons.some(r => /sirf billi wala sakht filter/.test(r)));
check("filter: UI labels + banner say Cat only/Dog only, both languages",
  html.includes("Cat only") && html.includes("Dog only") && html.includes("Sirf billi") && html.includes("Sirf kutta") &&
  html.includes("Dog-only filter is ON") && html.includes("Sirf-kutta filter ON hai") &&
  html.includes("No species filter") && html.includes("Species filter nahi laga") &&
  /kindFilter\(inputsNow\.preferredKind\)/.test(html));
const guideDog = A.guideRoute("gentle dog chahiye, house, kids, budget 200", "ur");
check("filter: Guide-parsed dog request yields dogs only",
  A.matchPets(guideDog.finalInputs).every(p => p.kind === "Dog"));
check("scoreNote: dynamic actual top score, 86.2 only as model maximum, both languages",
  html.includes('id="scoreNote"') && !html.includes('data-i18n="scoreNote"') &&
  !html.includes("Why is the top score 86.2%") &&
  html.includes("Your top score here is ") && html.includes("Aap ka sab se zyada score yahan ") &&
  html.includes("86.2% is the model's maximum, not necessarily your result") &&
  html.includes("86.2% model ki zyada se zyada had hai, zaroori nahi aap ka result bhi wahi ho") &&
  /renderScoreNote\(top\.length \? top\[0\]\.compatibilityPercent : null\)/.test(html) &&
  /renderScoreNote\(null\)/.test(html));
const zeroHours = A.matchPets(Object.assign({}, apartment, { hoursPerDay: 0 }));
eq("gate: 0h/day Milo score unchanged 79.5", zeroHours[0].compatibilityPercent, 79.5);
check("gate: 0h/day is Not ready yet, no strong wording, EN+UR",
  zeroHours[0].effectiveBand === "not-ready" && zeroHours[0].readiness === "not-ready" &&
  /Not ready yet/.test(zeroHours[0].summary) && !/strong/i.test(zeroHours[0].summary) &&
  /Not ready yet/.test(zeroHours[0].warnings[0]) &&
  /Abhi tayyar nahi/.test(A.matchPets(Object.assign({}, apartment, { hoursPerDay: 0 }), 3, "ur")[0].summary) &&
  !/mazboot/i.test(A.matchPets(Object.assign({}, apartment, { hoursPerDay: 0 }), 3, "ur")[0].summary));
check("gate: alone 10h and 16h all not-ready; alone 8h still ready",
  A.matchPets(Object.assign({}, apartment, { aloneHoursPerDay: 10 })).every(p => p.effectiveBand === "not-ready") &&
  A.matchPets(Object.assign({}, apartment, { aloneHoursPerDay: 16 })).every(p => p.effectiveBand === "not-ready") &&
  A.matchPets(Object.assign({}, apartment, { aloneHoursPerDay: 8 })).every(p => p.effectiveBand !== "not-ready"));
check("gate: presets unchanged (apartment/yard strong 86.2, weak score 26.7)",
  topA[0].effectiveBand === "strong" && topA[0].compatibilityPercent === 86.2 &&
  topY[0].effectiveBand === "strong" && topY[0].compatibilityPercent === 86.2 &&
  A.matchPets(weak)[0].compatibilityPercent === 26.7);
check("gate: sponsor status warns not-ready despite eligibility, both languages",
  html.includes("But Match says NOT READY YET") && html.includes("ABHI TAYYAR NAHI") &&
  /p\.effectiveBand === "not-ready"/.test(html));
const prevSettings = { home: 2, activity: 2, kids: 1, experience: 2, hoursPerDay: 5, budgetRMPerMonth: 250, preferredKind: 1, aloneHoursPerDay: 3 };
const fullReq = A.guideRoute("gentle dog chahiye, house, kids, budget 200", "ur", prevSettings);
check("guide full: 3+ details reset unmentioned to defaults, not previous",
  fullReq.requestMode === "full" && fullReq.resetToDefaults === true &&
  fullReq.finalInputs.experience === 0 && fullReq.finalInputs.hoursPerDay === 3 &&
  fullReq.finalInputs.aloneHoursPerDay === 4 && fullReq.finalInputs.preferredKind === 2 &&
  fullReq.finalInputs.budgetRMPerMonth === 200 && fullReq.finalInputs.home === 1);
check("guide full: reply says reset + lists all 8 current settings, EN+UR",
  /nayi mukammal request/.test(fullReq.reply) && /default par reset/.test(fullReq.reply) &&
  /current 8 settings/.test(fullReq.reply) && fullReq.currentSettings.split("; ").length === 8 &&
  /new full request/.test(A.guideRoute("gentle dog, house, kids, budget 200", "en", prevSettings).reply) &&
  /Current 8 settings:/.test(A.guideRoute("gentle dog, house, kids, budget 200", "en", prevSettings).reply));
const partialReq = A.guideRoute("budget 200 kar do", "ur", prevSettings);
check("guide partial: 1 detail keeps other settings + lists all 8, EN+UR",
  partialReq.requestMode === "partial" && partialReq.resetToDefaults === false &&
  partialReq.finalInputs.budgetRMPerMonth === 200 && partialReq.finalInputs.home === 2 &&
  partialReq.finalInputs.kids === 1 && partialReq.finalInputs.activity === 2 &&
  partialReq.finalInputs.preferredKind === 1 &&
  /chhoti tabdeeli/.test(partialReq.reply) && partialReq.currentSettings.split("; ").length === 8 &&
  /small change/.test(A.guideRoute("budget 200", "en", prevSettings).reply));
check("guide threshold: 2 details partial, 3 details full",
  A.guideRoute("dog, budget 200", "en", prevSettings).requestMode === "partial" &&
  A.guideRoute("dog, house, budget 200", "en", prevSettings).requestMode === "full" &&
  A.guideRoute("dog, house, budget 200", "en", prevSettings).finalInputs.kids === 0);
check("guide UI: passes current inputs and applies finalInputs",
  /currentInputs: readInputs\(\)/.test(html) && /r\.finalInputs \|\| r\.parsedInputs/.test(html));
check("guide example: cat example final inputs stay the preset scenario",
  JSON.stringify(A.guideRoute("I want a cat for my apartment", "en",
    { home: 0, activity: 0, kids: 0, experience: 0, hoursPerDay: 3, budgetRMPerMonth: 150, preferredKind: 1, aloneHoursPerDay: 4 }).finalInputs) ===
  JSON.stringify({ home: 0, activity: 0, kids: 0, experience: 0, hoursPerDay: 3, budgetRMPerMonth: 150, preferredKind: 1, aloneHoursPerDay: 4 }));
check("chat note: language switch does not translate old messages, both languages (point 5 kept)",
  html.includes("Changing language does not translate older messages: they stay exactly as written") &&
  html.includes("Zaban badalne se purane messages translate nahi hotay") &&
  html.includes("New replies use the language you pick") &&
  html.includes("Naye jawab chuni hui zaban mein aayenge"));



// --- Mobile layout CSS fix 23 Dec 2026 (v1.2.2): phone <=768px one
//     column everywhere; desktop base rules must stay byte-identical. ---
const phoneCss = html.slice(html.indexOf("@media (max-width:768px)"),
  html.indexOf("@media (max-width:560px)"));
check("mobilecss: phone block exists and old squeezed breakpoints are gone",
  phoneCss.length > 500 &&
  !html.includes("@media (max-width:640px)") &&
  !html.includes("@media (max-width:760px)") &&
  !html.includes("@media (max-width:380px)"));
check("mobilecss: desktop base layout unchanged (3-col agents, auto-fit grids)",
  html.includes("#agentCards{grid-template-columns:repeat(3,1fr)}") &&
  html.includes(".grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px}") &&
  html.includes(".form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:14px}") &&
  html.includes("header,main,footer{max-width:1060px;margin:auto;padding:20px"));
check("mobilecss: agent cards stacked 1 column, compact, Talk button full-width 48px",
  phoneCss.includes(".grid,#agentCards,#matchResults{grid-template-columns:1fr}") &&
  phoneCss.includes(".agent-card p{display:none}") &&
  phoneCss.includes(".agent-card button{grid-column:1/-1;width:100%;min-height:48px") &&
  !phoneCss.includes("repeat(3,1fr)"));
check("mobilecss: match 8 inputs + sponsor fields 1 column full-width",
  phoneCss.includes(".form-grid{grid-template-columns:1fr;gap:12px}") &&
  !phoneCss.includes("repeat(2,1fr)") &&
  phoneCss.includes("input,select{font-size:16px;min-height:48px}"));
check("mobilecss: preset buttons wrap >=44px, match/sponsor actions full-width 48px",
  phoneCss.includes('#match .row button[data-preset]{flex:1 1 150px;min-height:48px}') &&
  phoneCss.includes('#matchForm button[type="submit"],#shareBtn,#clearBtn,#sponsorForm button[type="submit"]{width:100%;min-height:48px}'));
check("mobilecss: result cards 1 column, readable 16px + breakdown 15px",
  phoneCss.includes("#matchResults{font-size:16px}") &&
  phoneCss.includes(".breakdown{font-size:.95rem}") &&
  phoneCss.includes("body{font-size:16px"));
check("mobilecss: no sideways page scroll, table scrolls only inside its wrap",
  phoneCss.includes("html,body{overflow-x:hidden}") &&
  phoneCss.includes(".grid>*,.form-grid>*,.row>*{min-width:0}") &&
  phoneCss.includes(".table-wrap{max-width:100%;overflow-x:auto") &&
  phoneCss.includes(".table-wrap table{min-width:520px}"));
check("mobilecss: tap targets 48px buttons, quick chips wrap >=44px, chat kept",
  phoneCss.includes("button,.btn,.lang-switch button{min-height:48px}") &&
  phoneCss.includes(".quick{flex:1 1 150px;min-height:44px}") &&
  html.includes("@media (max-width:560px){.msg.user{margin-left:0}.msg.agent{margin-right:0}}") &&
  !phoneCss.includes("#chatLog{") && !phoneCss.includes(".msg{"));
check("mobilecss: 360/390/430 widths fit - no fixed px width over 330 in phone block",
  ![...phoneCss.matchAll(/(?:^|[;{])\s*(?:min-)?width:(\d+)px/g)]
    .some(m => +m[1] > 330 && !phoneCss.slice(Math.max(0, m.index - 30), m.index).includes("table")));
check("mobilecss: logic untouched - guide dog EN + Roman Urdu cat still route/parse",
  A.guideRoute("gentle dog, house, kids, budget 200", "en").finalInputs.preferredKind === 2 &&
  A.guideRoute("mujhe billi chahiye apartment ke liye", "ur").route === "match");
check("mobilecss: sponsor 59.9 vs 60 rule unchanged",
  A.sponsorEligibility("milo", 59.9).eligible === false &&
  A.sponsorEligibility("milo", 60).eligible === true);

console.log("\nQA RESULT: " + passed + " passed, " + failed + " failed, " + (passed + failed) + " total");
process.exit(failed ? 1 : 0);
