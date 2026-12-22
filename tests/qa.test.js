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
eq("match agent declares 6 inputs", manifest.agents[1].inputs.length, 6);
eq("match input names", manifest.agents[1].inputs.map(i => i.name).join(","), "home,activity,kids,experience,hoursPerDay,budgetRMPerMonth");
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
eq("pet count", A.PETS.length, 6);
check("required pets present (Bella/Raja/Kopi/Milo)",
  ["bella","raja","kopi","milo"].every(id => A.PETS.some(p => p.id === id)));

const apartment = { home: 0, activity: 0, kids: 0, experience: 0, hoursPerDay: 3, budgetRMPerMonth: 150 };
const yard = { home: 2, activity: 2, kids: 1, experience: 2, hoursPerDay: 5, budgetRMPerMonth: 250 };
const weak = { home: 0, activity: 2, kids: 2, experience: 0, hoursPerDay: 0.5, budgetRMPerMonth: 30 };

const topA = A.matchPets(apartment);
eq("match returns exactly top-3", topA.length, 3);
eq("apartment preset #1 is Milo", topA[0].name, "Milo");
eq("apartment preset #1 score", topA[0].compatibilityPercent, 86.2);
check("top-3 sorted descending", topA[0].compatibilityPercent >= topA[1].compatibilityPercent && topA[1].compatibilityPercent >= topA[2].compatibilityPercent);
check("every top-3 pet has >=1 reason", topA.every(p => p.reasons.length >= 1));
check("reasons+warnings cover all 6 inputs", topA.every(p => p.reasons.length + p.warnings.length === 6));
check("all 6 scores within 0-100", A.matchPets(apartment, 6).every(p => p.compatibilityPercent >= 0 && p.compatibilityPercent <= 100));

const topY = A.matchPets(yard);
eq("yard preset #1 is Bella", topY[0].name, "Bella");
eq("yard preset #1 score", topY[0].compatibilityPercent, 86.2);
check("yard top-2 both >=60 (Bella, Raja)", topY[0].compatibilityPercent >= 60 && topY[1].name === "Raja" && topY[1].compatibilityPercent >= 60);

const topW = A.matchPets(weak, 6);
check("weak preset: all 6 pets below 60", topW.every(p => p.compatibilityPercent < 60));
eq("weak preset best score", topW[0].compatibilityPercent, 26.5);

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
["home","activity","kids","experience","hoursPerDay","budgetRMPerMonth"].forEach(id =>
  check("html has input #" + id, html.includes('id="' + id + '"')));
["hero","agents","chat","match","sponsor","manifest"].forEach(s =>
  check("html screenshot section: " + s, html.includes('data-screenshot="' + s + '"')));
check("html screenshot query states present", ["shot", "match", "sponsor", "weak"].every(w => html.includes(w)));
check("html has no external http(s) resources", !/(src|href)="https?:\/\//.test(html));
check("runtime makes no network calls", !/fetch\(|XMLHttpRequest|WebSocket/.test(runtimeSrc));
check("html says no server/fee/card", /koi server, account, fee ya card nahi/.test(html));

console.log("\nQA RESULT: " + passed + " passed, " + failed + " failed, " + (passed + failed) + " total");
process.exit(failed ? 1 : 0);
