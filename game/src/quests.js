// Quests: activation by day, progress tracking, completion and rewards.
import { QUESTS } from './config.js';

export function questById(id) {
  return QUESTS.find((q) => q.id === id);
}

/** Quests available today that are neither active nor done. */
export function availableQuests(state) {
  return QUESTS.filter(
    (q) => q.day <= state.day && !state.questsActive.includes(q.id) && !state.questsDone.includes(q.id),
  );
}

/** Active quests with their progress object (kept on the runtime, not saved). */
export function createQuestProgress() {
  const progress = {};
  for (const q of QUESTS) progress[q.id] = 0;
  return progress;
}

/** Bump progress for a quest need of the given kind. Returns quests completed. */
export function trackEvent(state, progress, kind, detail) {
  const completed = [];
  for (const id of [...state.questsActive]) {
    const q = questById(id);
    if (!q) continue;
    const need = q.need;
    let hit = false;
    if (kind === 'cook' && need.cook === detail) hit = true;
    if (kind === 'buy' && need.buy === detail) hit = true;
    if (kind === 'serve' && need.serve === detail) hit = true;
    if (kind === 'deliver' && need.deliver === detail) hit = true;
    if (kind === 'fish' && need.fish === detail) hit = true;
    if (kind === 'rush' && need.rush) hit = true;
    if (!hit) continue;
    progress[id] = (progress[id] ?? 0) + 1;
    const target = need.count ?? need.rush ?? 1;
    if (progress[id] >= target) {
      state.questsActive = state.questsActive.filter((x) => x !== id);
      state.questsDone.push(id);
      state.coins += q.reward.coins;
      state.rep += q.reward.rep;
      state.bestRep = Math.max(state.bestRep, state.rep);
      completed.push(q);
    }
  }
  // Rep-based quest (q12): complete the moment the threshold is reached.
  for (const id of [...state.questsActive]) {
    const q = questById(id);
    if (q && q.need.rep && state.rep >= q.need.rep) {
      state.questsActive = state.questsActive.filter((x) => x !== id);
      state.questsDone.push(id);
      state.coins += q.reward.coins;
      state.rep += q.reward.rep;
      state.bestRep = Math.max(state.bestRep, state.rep);
      completed.push(q);
    }
  }
  return completed;
}

/** Activate every quest of the new day that is not done yet. */
export function activateDayQuests(state) {
  for (const q of QUESTS) {
    if (q.day === state.day && !state.questsDone.includes(q.id) && !state.questsActive.includes(q.id)) {
      state.questsActive.push(q.id);
    }
  }
}

/** Human-readable progress line for a quest. */
export function questProgressText(q, progress, state) {
  const need = q.need;
  if (need.rep) return `Reputasi ${state ? state.rep : 0}/${need.rep}`;
  const target = need.count ?? need.rush ?? 1;
  const have = progress[q.id] ?? 0;
  return `${Math.min(have, target)}/${target}`;
}
