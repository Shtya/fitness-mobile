import AsyncStorage from '@react-native-async-storage/async-storage';
import { loadUserFromStorage } from '../screens/workouts/useUser';

/**
 * AsyncStorage for data that belongs to the signed-in user.
 * Each key is stored per user, so whoever signs in next on this phone never sees it,
 * while work that was not sent yet is still there when its owner signs in again.
 */

const keyFor = (key, userId) => `${key}:user:${userId}`;

/** Keys older versions of the app shared between users. */
const SHARED_KEYS = [
  '@so7bafit_todos_v1',
  '@so7bafit_folders_v1',
  '@so7bafit_todos_pending_v1',
  '@so7bafit_boards_v1',
  '@so7bafit_calendar_v1',
  '@so7bafit_calendar_pending_v1',
  '@so7bafit_nutrition_draft_queue',
  '@so7bafit_nutrition_progress_v1',
  '@reminders_pending_ops',
  'dailycal_profile_v4',
  'dailycal_meal_v3',
];

/** Copies of server data, and the queue that must be empty before the copy may be dropped. */
const SERVER_COPIES = {
  '@so7bafit_todos_v1': '@so7bafit_todos_pending_v1',
  '@so7bafit_folders_v1': '@so7bafit_todos_pending_v1',
  '@so7bafit_calendar_v1': '@so7bafit_calendar_pending_v1',
  '@so7bafit_nutrition_progress_v1': '@so7bafit_nutrition_draft_queue',
  '@so7bafit_nutrition_plan_v2': '@so7bafit_nutrition_draft_queue',
  '@so7bafit_nutrition_week_v2': '@so7bafit_nutrition_draft_queue',
  '@so7bafit_nutrition_history_v2': '@so7bafit_nutrition_draft_queue',
  '@so7bafit_prefs_v1': '@so7bafit_prefs_v1_queue',
  '@so7bafit_reminders_v2': '@so7bafit_reminders_v2_queue',
  '@so7bafit_calendar_v2': '@so7bafit_calendar_v2_queue',
  '@so7bafit_inbox_v1': '@so7bafit_inbox_v1_queue',
  '@so7bafit_chat_v1': '@so7bafit_chat_v1_queue',
};

async function currentUserId() {
  return (await loadUserFromStorage())?.id ?? null;
}

async function read(key, userId) {
  const own = await AsyncStorage.getItem(keyFor(key, userId));
  if (own !== null || !SHARED_KEYS.includes(key)) return own;
  // Saved by an older version of the app: hand it to the user who is signed in now.
  const shared = await AsyncStorage.getItem(key);
  if (shared === null) return null;
  await AsyncStorage.setItem(keyFor(key, userId), shared);
  await AsyncStorage.removeItem(key);
  return shared;
}

const UserStorage = {
  currentUserId,

  // For work that outlives a screen: it says whose data it is, so something that finishes after
  // another user signed in is never written to them.
  getItemOf: (userId, key) => read(key, userId),

  async setItemOf(userId, key, value) {
    if ((await currentUserId()) !== userId) return;
    await AsyncStorage.setItem(keyFor(key, userId), value);
  },

  removeItemOf: (userId, key) => AsyncStorage.removeItem(keyFor(key, userId)),

  async getItem(key) {
    const userId = await currentUserId();
    return userId ? read(key, userId) : null;
  },

  async setItem(key, value) {
    const userId = await currentUserId();
    // A save that finishes after sign-out has no owner any more.
    if (!userId) return;
    await AsyncStorage.setItem(keyFor(key, userId), value);
    if (SHARED_KEYS.includes(key)) await AsyncStorage.removeItem(key);
  },

  /** Call while the user is still known. `everything` is for a deleted account. */
  async clearOnSignOut({ everything = false } = {}) {
    const userId = await currentUserId();
    if (!userId) return;
    if (everything) {
      const keys = await AsyncStorage.getAllKeys();
      const own = keys.filter(k => k.endsWith(`:user:${userId}`));
      await AsyncStorage.multiRemove([...own, ...SHARED_KEYS]);
      return;
    }
    for (const key of SHARED_KEYS) await read(key, userId);
    for (const [copy, queue] of Object.entries(SERVER_COPIES)) {
      const waiting = await read(queue, userId);
      if (!waiting || waiting === '[]') await AsyncStorage.removeItem(keyFor(copy, userId));
    }
  },
};

export default UserStorage;
