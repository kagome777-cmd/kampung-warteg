# KAMPUNG WARTEG — 7 Districts, 12 Quests, 18 Recipes, 2 Endings

*A tiny open world that runs on rice and gossip.*

[![make.fun bounty](https://make.fun/badge/best-open-world-game-20261224-0000.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![rank](https://make.fun/badge/best-open-world-game-20261224-0000/kagome777-cmd/kampung-warteg/rank.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)
[![reward](https://make.fun/badge/best-open-world-game-20261224-0000/kagome777-cmd/kampung-warteg/reward.svg)](https://make.fun/bounty/best-open-world-game-20261224-0000)

An original open-world game built for the make.fun bounty
[Make the best open world game](https://make.fun/bounty/best-open-world-game-20261224-0000).

Sari inherits Bu Tini's warteg (a small Indonesian food stall) and must keep it
alive against Pak Bram's 24-hour minimarket. Explore a seven-district kampung on
foot or by motorbike, listen to the neighbours, shop at the morning market, cook
to their cravings, and survive the 60-second lunch rush — for three days, until
the festival decides whether the warteg becomes a legend.

## The world

- **7 districts**: Warteg Bu Tini, Gang Masjid, Lapangan Bola, Pasar Pagi,
  Jembatan Sungai, Pos Ronda, and Warung Kopi & Bengkel — linked by dirt roads,
  with a river you can only cross on the bridge.
- **4-minute day cycle** with a real clock (06:00–21:00), daylight that fades
  to dusk, and a festival with lanterns and fireworks on the evening of day 3.
- **Minimap with a route line** from Sari to the warteg, so you always know
  where home is.

## The loop

1. Talk to the 9 neighbours — each has a craving and a story.
2. Buy ingredients at Pasar Pagi (Mbak Wulan's stall).
3. Cook at the warteg stove — 18 recipes, unlocked by reputation.
4. Serve the 60-second lunch rush at noon; every served dish earns coins and
   reputation.
5. Spend coins on 5 upgrades (motorbike, second stove, bigger rice pot, new
   chairs, a bamboo fishing rod), fish lele at the bridge, and finish 12 quests.
6. Day 3 ends at the festival: reputation ★60 or more earns the
   **Warteg Legenda** ending; anything less is **Warteg Bertahan**.

## Controls

WASD / arrows to walk • E to talk, shop, cook, deliver • F to fish at the river •
M to mount the motorbike • Space to catch a fish • P to pause • click a customer
to serve their order. Progress autosaves (localStorage) — continue any time.

## Play it

Static files only — no build step, no network requests. Open `game/index.html`
in a desktop browser, or `node serve.ts` and visit http://localhost:8080.

## Originality

Every name, character, line of dialogue and recipe is original. The pixel art
is one locked 16px top-down style: characters, houses, trees, crops, tiles
and props come from the Farm RPG (Maeve), Legacy Collection / TinyRPG
(Ansimuz, CC0) and Pixel Art Top Down Basic (Cainos) packs in the Kantor AI
Aset folder — used as part of this game only, never redistributed as a pack —
and the kampung-specific buildings (warteg, mosque, market stalls, ronda
post, bengkel, bridge, motorbike, fish) were drawn new in the same 16px
style and palette. Full attribution and licences: `ASSETS.md` and
`game/assets/pixel/manifest.json`. Tiny Swords was excluded (medieval theme,
64px grid, no-redistribution). Sound is synthesized with WebAudio; there are
no audio files.
