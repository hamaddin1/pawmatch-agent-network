# PawMatch Agent Network — Open Agentic Web

Teen browser-local agents par mabni demo website. **Koi server, account, fee ya card nahi** — sab kuch browser mein chalta hai, data device se bahar nahi jata.

## Files

| File | Kaam |
|---|---|
| `index.html` | Interface: agent cards, Guide chat, Match form (8 inputs), Sponsor panel, manifest table |
| `agents.json` | Public agent-network manifest: network + 3 agents + capabilities + inputs/outputs |
| `runtime.js` | Browser runtime: guide routing, pet scoring/ranking, simulated sponsor eligibility (Node mein bhi load hota hai QA ke liye) |
| `tests/qa.test.js` | QA test suite (plain Node, koi dependency nahi) |

## Agents

1. **Guide Agent** (`guide`) — English/Roman Urdu request samajh kar Match ya Sponsor agent ke paas route karta hai.
2. **Match Agent** (`match`) — 8 inputs (home, activity, kids, experience, hours/day, budget RM/month, cat/dog preference, alone hours/day) se 12 sample pets (Milo, Bella, Kopi, Raja, Siti, Ah Boy, Luna, Rocky, Mimi, Bruno, Zara, Tommy) score karke **top-3 wajah + warnings + per-input breakdown ke saath** deta hai.
3. **Sponsor Agent** (`sponsor`) — **60%+** compatibility par meal eligibility batata hai.

## ⚠ SIMULATED — saaf baat

Sponsor meal **SIMULATED** hai: asal sponsor, payment, meal ya claim maujood nahi. Pet profiles sample hain; % compatibility ka andaza hai, adoption kamyabi ki probability nahi. Model/weights aur pets maujooda PawMatch Fund demo se liye gaye hain. `agents.json` is demo ka apna public manifest hai — kisi external registry ki certification ka dawa nahi.

## Chalana / Run

`index.html` browser mein kholen (file se bhi chalega), ya kisi bhi static host par teeno files (`index.html`, `agents.json`, `runtime.js`) rakh dein. Koi build step nahi.

## QA

```
node tests/qa.test.js
```

Result (22 Dec 2026, v1.1.0): **99 passed, 0 failed, 99 total.**

## Screenshots (parent/browser ke liye tayyar states)

Page ke sections par `data-screenshot` markers hain: `hero`, `agents`, `chat`, `match`, `sponsor`, `manifest`.
Deterministic states URL query se:

- `index.html?shot=guide` — Guide chat + default results
- `index.html?shot=match` — calm-apartment preset, top-3 (Milo 86.2%)
- `index.html?shot=weak` — weak-fit preset, sab pets 60% se neeche (best 26.7%)
- `index.html?shot=cat` — cat-only preset, top-3 sab billiyan
- `index.html?shot=sponsor` — Sponsor panel, SIMULATED banner + eligible result

## Status

Static demo v1.1.0 (local build; live site par push approval ke baad jayega). Devpost join/submit abhi nahi kiya gaya.
