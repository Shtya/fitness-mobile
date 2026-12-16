// helpers/draftQueue.js
//
// The queue of changes that still have to reach the server (the nutrition screen's DraftQueue).
// A change is written here first and only then sent, so closing the app or losing the network
// in the middle of a request cannot lose it.
//
//   - one entry per `dedupeKey` (one meal on one day): a newer change replaces the older one
//   - an entry leaves the queue only when the server confirmed that very version of it
//   - a change made while the older version is on its way stays, and is sent next
//   - an answer that never came means "send again": the server keeps one log for each meal of a
//     day, so a repeat updates that log and never adds a second one
const MINUTE = 60 * 1000;
const MAX_WAIT = 5 * MINUTE;
const REFUSED_KEEP = 30 * 24 * 60 * MINUTE;

/** Refused for good: the same payload will not be accepted later. */
export function isRefused(error) {
  const status = Number(error?.response?.status || 0);
  return status >= 400 && status < 500 && ![401, 403, 408, 409, 425, 429].includes(status);
}

export const retryDelay = attempts => Math.min(MAX_WAIT, 1000 * 2 ** Math.max(1, attempts));

const makeId = () => `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

/**
 *   load(owner) → entries, save(owner, entries)   where the queue is kept, one per user
 *   send(entry) → the server's answer
 *   isOwner(owner) → false once someone else is signed in: nothing is sent with their account
 *   onSent(entry, answer)   called before the entry leaves the queue
 *   entry.lane   entries of one lane are sent in order: one waits while an older one cannot be sent
 *   upgrade(entry)   an entry saved by an older version of the app, in today's shape (null drops it)
 */
export function createDraftQueue({ load, save, send, isOwner = () => true, onSent, upgrade = x => x, now = Date.now }) {
  let owner = null;
  let state = { items: [], syncing: false };
  let writing = Promise.resolve();
  let running = null;
  const listeners = new Set();

  const set = patch => {
    state = { ...state, ...patch };
    listeners.forEach(fn => fn());
  };

  const persist = () => {
    const who = owner;
    writing = writing.then(() => (who === owner ? save(who, state.items) : undefined)).catch(() => {});
    return writing;
  };

  async function open(who) {
    owner = who;
    set({ items: [], syncing: false });
    const saved = await Promise.resolve(load(who)).catch(() => []);
    if (owner !== who) return;
    const old = (Array.isArray(saved) ? saved : [])
      .map(upgrade)
      .filter(Boolean)
      // Refused entries are tried once more each time the app opens, for a month.
      .filter(x => !x.refused || now() - x.createdAt < REFUSED_KEEP)
      .map(x => ({ attempts: 0, createdAt: now(), ...x, refused: false, nextAt: 0, _id: x._id || makeId() }));
    // Anything added while the saved queue was being read is newer than it.
    const keys = new Set(state.items.map(x => x.dedupeKey));
    set({ items: [...old.filter(x => !keys.has(x.dedupeKey)), ...state.items] });
  }

  function close() {
    owner = null;
    set({ items: [], syncing: false });
  }

  /** On screen at once; the promise ends when it is also on the device. */
  function push(entry) {
    const before = state.items.find(x => x.dedupeKey === entry.dedupeKey);
    const next = { ...entry, _id: makeId(), createdAt: before?.createdAt ?? now(), attempts: 0, nextAt: 0, refused: false };
    // In the place of the older one: something after it may need it to be there first.
    set({ items: before ? state.items.map(x => (x === before ? next : x)) : [...state.items, next] });
    return persist();
  }

  /** Gives up an entry: the user threw it away. */
  function drop(dedupeKey) {
    set({ items: state.items.filter(x => x.dedupeKey !== dedupeKey) });
    return persist();
  }

  /** Notes progress in an entry without making it a new one (a file that is already uploaded). */
  function note(id, patch) {
    replace(id, patch);
    return persist();
  }

  const replace = (id, patch) => set({ items: state.items.map(x => (x._id === id ? { ...x, ...patch } : x)) });

  const due = (x, force) => force === true || (!x.refused && (!!force || x.nextAt <= now()));
  const held = x => !!x.lane && state.items.slice(0, state.items.indexOf(x)).some(y => y.lane === x.lane && !y.refused);

  async function run(force) {
    const who = owner;
    const tried = new Set();
    set({ syncing: true });
    for (;;) {
      const entry = state.items.find(x => !tried.has(x._id) && due(x, force) && !held(x));
      if (!entry || who !== owner || !(await isOwner(who))) break;
      tried.add(entry._id);
      // It must be on the device before it is on its way.
      await writing;
      try {
        const answer = await send(entry);
        if (who !== owner) break;
        onSent?.(entry, answer);
        set({ items: state.items.filter(x => x._id !== entry._id) });
        await persist();
      } catch (error) {
        if (who !== owner) break;
        const attempts = entry.attempts + 1;
        replace(entry._id, { attempts, refused: isRefused(error), nextAt: now() + retryDelay(attempts) });
        await persist();
        // No answer at all: the others would only wait for the same timeout.
        if (!error?.response) break;
      }
    }
    if (who === owner) set({ syncing: false });
  }

  /** Sends what is due. `force` also sends what waits for its next try, and what was refused unless it is 'waiting'. */
  function flush({ force = false } = {}) {
    if (!owner) return Promise.resolve();
    if (running) return running;
    if (!state.items.some(x => due(x, force))) return Promise.resolve();
    running = run(force).finally(() => {
      running = null;
    });
    return running;
  }

  return {
    open,
    close,
    push,
    drop,
    note,
    flush,
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    /** When the next entry is due, or null when none is waiting. */
    nextDue() {
      const times = state.items.filter(x => !x.refused).map(x => x.nextAt);
      return times.length ? Math.min(...times) : null;
    },
    written: () => writing,
  };
}
