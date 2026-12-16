/**
 * The messages of one conversation: putting together what is saved, what the server sends and
 * what arrives live. Always from the oldest to the newest, each one once.
 */

const person = u => (u ? { id: u.id, name: u.name ?? null, email: u.email ?? null } : null);

/** Only what the screen shows, so a long conversation stays small on the phone. */
export function toMessage(m) {
  return {
    id: m.id,
    clientId: m.clientId ?? m.tempId ?? null,
    sender: person(m.sender) ?? { id: m.senderId ?? null },
    content: m.content ?? null,
    messageType: m.messageType || 'text',
    attachments: m.attachments ?? [],
    readBy: m.readBy ?? null,
    created_at: m.created_at,
  };
}

const at = m => new Date(m.created_at).getTime();
const sameMessage = (a, b) => a.readBy === b.readBy && a.content === b.content && a.attachments?.length === b.attachments?.length;

/** Adds to a list; a message that did not change keeps its identity, and so does a list. */
export function addMessages(list, incoming) {
  const byId = new Map(list.map(m => [m.id, m]));
  let changed = false;
  for (const raw of incoming) {
    const m = toMessage(raw);
    const old = byId.get(m.id);
    if (old && sameMessage(old, m)) continue;
    byId.set(m.id, old ? { ...m, clientId: m.clientId ?? old.clientId } : m);
    changed = true;
  }
  return changed ? [...byId.values()].sort((a, b) => at(a) - at(b)) : list;
}

/**
 * The newest page from the server on top of what is known. When more was missed than one page
 * holds, the older part is let go, so there is never a hole in the middle.
 */
export function withNewest(thread, page, limit) {
  const full = page.length >= limit;
  const known = thread?.messages ?? [];
  const oldest = page.length ? at(page[0]) : 0;
  const newest = page.length ? at(page[page.length - 1]) : 0;
  const joins = page.some(m => known.some(k => k.id === m.id));
  if (!known.length || (full && !joins)) return { messages: addMessages([], page), hasMore: full };
  // What the server no longer has in the span of the page was deleted.
  const ids = new Set(page.map(m => m.id));
  const kept = known.filter(m => at(m) < oldest || at(m) > newest || ids.has(m.id));
  const messages = addMessages(kept.length === known.length ? known : kept, page);
  return messages === known && thread.hasMore === (full ? thread.hasMore : false) ? thread : { messages, hasMore: full ? thread.hasMore : false };
}

/** An older page. Pages are counted from the newest, so they can overlap with what is here. */
export function withOlder(thread, page, limit) {
  const messages = addMessages(thread.messages, page);
  return { messages, hasMore: page.length >= limit && messages.length > thread.messages.length };
}

/** My messages the other side has seen. */
export function seenBy(thread, readerId, readAt) {
  let changed = false;
  const messages = thread.messages.map(m => {
    if (m.readBy || m.sender?.id === readerId) return m;
    changed = true;
    return { ...m, readBy: readAt };
  });
  return changed ? { ...thread, messages } : thread;
}
