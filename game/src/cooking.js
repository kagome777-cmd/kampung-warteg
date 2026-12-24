// The lunch rush: at noon a 60-second rush starts, customers arrive with orders
// for unlocked recipes, and serving a dish they asked for earns coins + reputation.
// Cooking itself is a timed stove job started at the warteg.
import { RUSH_SECONDS, CUSTOMER_NAMES, RECIPES } from './config.js';
import { createRandom, pick } from './random.js';
import { recipeById, unlockedRecipes } from './world.js';

/** A cooking job on the stove: { recipeId, left } in seconds. */
export function createCooking() {
  return { jobs: [], rush: null };
}

export function startCooking(cooking, state, recipe, stoveSlots) {
  if (cooking.jobs.length >= stoveSlots) return 'penuh';
  if (!state.dishes) state.dishes = {};
  const ok = (() => {
    for (const [ing, n] of Object.entries(recipe.needs)) {
      if ((state.inventory[ing] ?? 0) < n) return false;
    }
    return true;
  })();
  if (!ok) return 'bahan';
  for (const [ing, n] of Object.entries(recipe.needs)) state.inventory[ing] -= n;
  cooking.jobs.push({ recipeId: recipe.id, left: recipe.time });
  return 'ok';
}

export function stepCooking(cooking, state, dt, onDone) {
  for (const job of cooking.jobs) job.left -= dt;
  const done = cooking.jobs.filter((j) => j.left <= 0);
  cooking.jobs = cooking.jobs.filter((j) => j.left > 0);
  for (const job of done) {
    state.dishes[job.recipeId] = (state.dishes[job.recipeId] ?? 0) + 1;
    if (onDone) onDone(recipeById(job.recipeId));
  }
  return done.length;
}

/** Rush state: { left, customers: [{name, recipeId, patience, served}], served, earned } */
export function startRush(seed, state, bonusSeconds) {
  const rnd = createRandom(seed);
  const pool = unlockedRecipes(state);
  const customers = [];
  for (let i = 0; i < 5; i++) {
    customers.push({
      name: CUSTOMER_NAMES[i % CUSTOMER_NAMES.length],
      recipeId: pick(rnd, pool).id,
      patience: 25 + rnd() * 20,
      served: false,
    });
  }
  return { left: RUSH_SECONDS + (bonusSeconds || 0), customers, served: 0, earned: 0, spawnIn: 6 };
}

export function stepRush(rush, state, dt, seed, onEvent) {
  if (!rush) return null;
  rush.left -= dt;
  rush.spawnIn -= dt;
  // A new customer walks in every few seconds while the rush runs.
  if (rush.spawnIn <= 0 && rush.left > 8) {
    const rnd = createRandom(seed + Math.floor(rush.left * 10));
    const pool = unlockedRecipes(state);
    rush.customers.push({
      name: pick(rnd, CUSTOMER_NAMES),
      recipeId: pick(rnd, pool).id,
      patience: 25 + rnd() * 20,
      served: false,
    });
    rush.spawnIn = 6 + rnd() * 4;
  }
  for (const c of rush.customers) if (!c.served) c.patience -= dt;
  const before = rush.customers.length;
  rush.customers = rush.customers.filter((c) => c.served || c.patience > 0);
  const left = before - rush.customers.length;
  if (left > 0 && onEvent) onEvent('left', left);
  if (rush.left <= 0) return 'done';
  return 'running';
}

/** Serve a dish to the first waiting customer who ordered it. */
export function serveDish(rush, state, recipeId, repBonus) {
  const c = rush.customers.find((x) => !x.served && x.recipeId === recipeId);
  if (!c) return null;
  if ((state.dishes[recipeId] ?? 0) < 1) return 'nodish';
  state.dishes[recipeId] -= 1;
  c.served = true;
  const recipe = recipeById(recipeId);
  const tip = Math.round(recipe.sell * 0.2);
  state.coins += recipe.sell + tip;
  state.rep += 1 + (repBonus || 0);
  state.bestRep = Math.max(state.bestRep, state.rep);
  state.totalServed += 1;
  rush.served += 1;
  rush.earned += recipe.sell + tip;
  return { customer: c, earned: recipe.sell + tip };
}

/** Serve straight from the stove stock outside the rush (neighbours' orders). */
export function serveFree(state, recipeId, repBonus) {
  if ((state.dishes[recipeId] ?? 0) < 1) return false;
  state.dishes[recipeId] -= 1;
  const recipe = recipeById(recipeId);
  state.coins += recipe.sell;
  state.rep += 1 + (repBonus || 0);
  state.bestRep = Math.max(state.bestRep, state.rep);
  state.totalServed += 1;
  return recipe.sell;
}

export { RECIPES };
