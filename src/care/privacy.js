import { listLinks, readReply } from './exchange.js';

// Only an invitation issued for an existing entry can withdraw that entry.
// The owner can still review a medical correction separately.
export async function collectPrivacyRequests(family, state, isCurrent) {
  const visible = new Set(state.observations.filter(entry => entry.visible).map(entry => entry.id));
  if (!visible.size) return state;
  const pending = listLinks(state.workspace, 'invitation').filter(link => visible.has(link.meta?.observation?.id));
  const replies = await Promise.allSettled(pending.map(link => readReply(link)));
  let updated = state;
  for (const [i, result] of replies.entries()) {
    if (!isCurrent()) return state;
    if (result.status !== 'fulfilled' || result.value.decision !== 'accepted' || result.value.reply?.visible !== false) continue;
    const { personId, observation } = pending[i].meta;
    updated = await family.hideReviewedObservation({id:observation.id, personId});
  }
  return updated;
}
