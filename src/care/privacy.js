import { privacyInvitations, readReply } from './exchange.js';

async function verify(link) {
  if (link.privacyDecision === 'private') return 'private';
  if (link.closed || (link.mode === 'connected' && !navigator.onLine)) return 'pending';
  try {
    const {decision, reply} = await readReply(link);
    if (decision === null || decision === 'declined') return 'clear';
    if (decision === 'accepted' && typeof reply?.visible === 'boolean') {
      return reply.visible ? 'clear' : 'private';
    }
  } catch {
    // Retry unreachable invitations the next time the owner prepares a brief.
  }
  return 'pending';
}

export async function collectPrivacyRequests(family, state, isCurrent) {
  const entries = new Map(state.observations.map(entry => [entry.id, entry]));
  const links = privacyInvitations(state.workspace).filter(link => {
    const entry = entries.get(link.meta.observation.id);
    return entry && entry.personId === link.meta.personId && !entry.privateRequest;
  });
  const decisions = await Promise.all(links.map(verify));
  const pending = new Map();
  let updated = state;
  for (const [i, link] of links.entries()) {
    if (!isCurrent()) break;
    const id = link.meta.observation.id;
    if (decisions[i] === 'private') {
      updated = await family.hideReviewedObservation({id, personId:link.meta.personId});
    } else if (decisions[i] === 'pending') {
      if (!pending.has(id)) pending.set(id, []);
      if (link.closed) pending.get(id).push(link.id);
    }
  }
  return {state:updated, pending};
}
