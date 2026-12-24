// Node logic tests for Kampung Warteg's pure modules (no browser needed).
//   node test/logic.mjs
import { buildMap, tileAt, isSolid, newState, cookDish, recipeById, hourOf, clockText, T_WATER, T_BRIDGE, T_ROAD } from '../game/src/world.js';
import { QUESTS } from '../game/src/config.js';
import { createQuestProgress, trackEvent, activateDayQuests } from '../game/src/quests.js';
import { createCooking, startCooking, stepCooking, startRush, serveDish } from '../game/src/cooking.js';
import { createFishing, startFishing, stepFishing, tryCatch } from '../game/src/fishing.js';

let pass = 0;
let fail = 0;
function check(name, cond, extra = '') {
  if (cond) { pass += 1; console.log(`ok   ${name}`); }
  else { fail += 1; console.log(`FAIL ${name} ${extra}`); }
}

// --- map ---
const map = buildMap(7);
check('river is water off the bridge', tileAt(map, 30, 31) === T_WATER);
check('bridge crosses the river', tileAt(map, 23, 31) === T_BRIDGE);
check('main road exists', tileAt(map, 20, 24) === T_ROAD);
check('warteg district is floor, not solid', !isSolid(map, 8, 15));
check('river is solid (no swimming)', isSolid(map, 30, 31));
check('bridge is walkable', !isSolid(map, 23, 31));

// --- clock ---
check('06:00 at clock 0', clockText(0) === '06:00');
check('12:00 at clock 96', clockText(96) === '12:00');
check('21:00 at clock 240', clockText(240) === '21:00');
check('hourOf midday', Math.abs(hourOf(96) - 12) < 0.01);

// --- cooking ---
const st = newState();
const rg = recipeById('nasi-goreng');
check('can cook nasi goreng with starting stock', cookDish(st, rg) === true);
check('ingredients consumed', st.inventory.beras === 1 && st.inventory.telur === 1);
check('dish stocked', st.dishes['nasi-goreng'] === 1);
const soto = recipeById('soto-ayam');
check('cannot cook soto without ayam+mie', cookDish(st, soto) === false);

// --- stove jobs ---
const cooking = createCooking();
const st2 = newState();
check('startCooking ok', startCooking(cooking, st2, rg, 1) === 'ok');
check('second job refused with 1 stove', startCooking(cooking, st2, rg, 1) === 'penuh');
stepCooking(cooking, st2, 6, null);
check('job finishes into a dish', st2.dishes['nasi-goreng'] === 1 && cooking.jobs.length === 0);

// --- quests ---
const st3 = newState();
const prog = createQuestProgress();
activateDayQuests(st3);
check('day-1 quests active', st3.questsActive.includes('q1') && st3.questsActive.includes('q2'));
const done = trackEvent(st3, prog, 'cook', 'nasi-goreng');
check('q1 completes on cooking nasi goreng', done.length === 1 && done[0].id === 'q1');
check('q1 reward paid', st3.coins === 500 + 300 && st3.rep === 5);
trackEvent(st3, prog, 'buy', 'sayur');
trackEvent(st3, prog, 'buy', 'sayur');
const done2 = trackEvent(st3, prog, 'buy', 'sayur');
check('q2 completes after 3 sayur', done2.length === 1 && done2[0].id === 'q2');
check('12 quests defined', QUESTS.length === 12);

// --- rush ---
const st4 = newState();
st4.rep = 10;
const rush = startRush(7, st4, 0);
check('rush starts with 5 customers', rush.customers.length === 5);
check('rush lasts 60s', rush.left === 60);
st4.dishes[rush.customers[0].recipeId] = 1;
const served = serveDish(rush, st4, rush.customers[0].recipeId, 0);
check('serveDish earns coins+rep', served !== null && served !== 'nodish' && st4.coins > 500 && st4.rep === 11);
check('rush served count', rush.served === 1);

// --- fishing ---
const fishing = createFishing();
startFishing(fishing, 'lele', false);
check('fishing starts active', fishing.active === true);
stepFishing(fishing, 0.5);
check('marker moves', fishing.pos > 0);
fishing.pos = fishing.zoneAt; // force the marker into the zone
const res = tryCatch(fishing);
check('catch inside the zone', res === 'catch' && fishing.active === false);
startFishing(fishing, 'nila', true);
fishing.pos = 0.01;
const res2 = tryCatch(fishing);
check('miss outside the zone retries', res2 === 'again' && fishing.active === true);
tryCatch(fishing); tryCatch(fishing);
check('3 misses end the round', fishing.active === false && fishing.result === 'miss');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
