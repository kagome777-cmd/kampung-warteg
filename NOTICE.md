# NOTICE — 3D assets and Sculta

## What this game is

Kampung Warteg is an original open-world game. All of its code, dialogue,
recipes, quests and game design are original works created for this project.

## 3D models

The 3D models used by the game (warteg stall, mosque, workshop, night post,
coffee shop, market stalls, houses, trees, lamps, benches) are original
works authored for this project. They were created from scratch as
**Sculta-Pipe scripts** (`.pipe` source files, kept in `assets/sculta/`
in this repository) and exported to GLB, then converted to embedded
JavaScript mesh data (`game/src/assets3d.js`) so the game stays
self-contained and offline. No downloaded models, textures, or third-party
assets are used. No Sculta source code is included in, linked by, or
distributed with the game; the game only ships the model data that the
scripts produce.

The human characters, motorbike, food, water, ground, roads and all
gameplay visuals are built procedurally in the game's own code
(`game/src/render3d.js`, `game/src/render.js`).

## Sculta

The models were generated with **Sculta** (`wrong-nebula/sculta`), a
headless 3D polyhedral modelling engine written in Rust, which is
licensed under the **GNU General Public License v3.0 or later (GPL-3.0-or-later)**.

- Sculta project: https://github.com/wrong-nebula/sculta
- License: GPL-3.0-or-later (see the Sculta repository for the full text)

Sculta itself is a tool used to produce the models; it is not distributed
with this game and its code is not part of this repository. The
Sculta-Pipe scripts in `assets/sculta/` are the human-readable source of
the models and are kept in this repository so the assets can be
regenerated and inspected.

## Game code license

The game's own code and content are under the license of this repository
(see the repository root). The model data in `game/src/assets3d.js` is
generated from the original `.pipe` scripts above and is covered by the
same repository license as the rest of the game's assets.
