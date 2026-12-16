// helpers/recipeData.js
//
// Recipes: the list (asked with the filters, kept on the phone for each page so it opens without a
// connection) and the client's favorites (a change shows at once, waits on the phone, and is sent
// when the connection is back). Images come from the server the app talks to, never another one.
import apiClient from './apiClient';
import CacheManager from './cacheManager';
import ENV from './env';
import { absoluteUrl } from './brandTheme';
import { createSyncStore } from './syncStore';

const quiet = { silentErrors: true };
export const PER_PAGE = 9;
export const SATIETY = ['LOW', 'MEDIUM', 'HIGH'];
export const SORTS = ['created_at', 'calories', 'protein', 'carbs', 'fat', 'title'];

const list = v => (Array.isArray(v) ? v.filter(x => x != null && String(x).trim()) : []);

export function mapRecipe(item) {
  const satiety = String(item?.satiety_index || '').toUpperCase();
  return {
    id: item?.id,
    title: item?.title || '',
    satiety: SATIETY.includes(satiety) ? satiety : 'MEDIUM',
    category: item?.meal_type || '',
    calories: Math.round(Number(item?.nutrition?.calories ?? 0)),
    protein: Number(item?.nutrition?.protein_g ?? 0),
    carbs: Number(item?.nutrition?.carbs_g ?? 0),
    fat: Number(item?.nutrition?.fat_g ?? 0),
    ingredients: list(item?.ingredients),
    creamIngredients: list(item?.cream_ingredients),
    sauceIngredients: list(item?.sauce_ingredients),
    directions: list(item?.directions),
    tips: list(item?.tips),
    videoUrl: /^https?:\/\//i.test(item?.video_url || '') ? item.video_url : '',
    imageUrl: absoluteUrl(item?.image_url, ENV.BASE_IMG_URL) || '',
    createdAt: item?.created_at || '',
  };
}

/** The request for one page, from what the client chose. */
export function listParams({ page = 1, search = '', mealType = 'all', satiety = '', maxCalories = null, sortBy = 'created_at' }) {
  const p = { page, limit: PER_PAGE, is_active: true, sort_by: sortBy };
  if (search.trim()) p.search = search.trim();
  if (mealType && mealType !== 'all') p.meal_type = mealType;
  if (satiety) p.satiety_index = satiety;
  if (maxCalories) p.max_calories = maxCalories;
  return p;
}

const FRESH = 5 * 60 * 1000;
const KEEP = 7 * 24 * 60 * 60 * 1000;

/**
 * The newest answer when the server gives one; otherwise the copy kept on the phone, marked `saved`.
 * A copy younger than `fresh` is shown without asking (`force` asks anyway). The cache is kept for
 * the signed-in user only (CacheManager scope).
 */
async function cached(key, ask, { fresh = FRESH, force = false } = {}) {
  const name = `recipes2_${key}`;
  const copy = await CacheManager.get(name).catch(() => ({}));
  const at = copy?.data?.at || 0;
  if (!force && copy?.data && Date.now() - at < fresh) return { data: copy.data.value, saved: false };
  try {
    const value = await ask();
    CacheManager.set(name, { value, at: Date.now() }, KEEP).catch(() => {});
    return { data: value, saved: false };
  } catch (e) {
    if (copy?.data) return { data: copy.data.value, saved: true, at };
    throw e;
  }
}

export const RecipesAPI = {
  stats: opts => cached('stats', async () => (await apiClient.get('/recipes/stats', quiet)).data, { fresh: 10 * 60 * 1000, ...opts }),
  meta: opts => cached('meta', async () => (await apiClient.get('/recipes/filters/meta', quiet)).data, { fresh: 30 * 60 * 1000, ...opts }),
  async page(params, opts) {
    const key = `list_${JSON.stringify(params)}`;
    const res = await cached(key, async () => (await apiClient.get('/recipes', { params, ...quiet })).data, opts);
    const items = (res.data?.items ?? []).map(mapRecipe).filter(r => r.id);
    return { items, total: Number(res.data?.total ?? items.length) || 0, saved: res.saved, at: res.at };
  },
};

// ── Favorites ───────────────────────────────────────────────────────────────

const store = createSyncStore({
  key: '@so7bafit_recipe_favorites_v1',
  data: { items: [] },
  async fetch() {
    const { data } = await apiClient.get('/recipes/user/favorites', { params: { page: 1, limit: 200 }, ...quiet });
    const server = (data?.items ?? []).map(mapRecipe).filter(r => r.id);
    return { items: applyWaiting(server) };
  },
  send: async entry => {
    if (entry.on) return (await apiClient.post(`/recipes/${entry.dedupeKey}/favorite`, undefined, quiet)).data;
    return (await apiClient.delete(`/recipes/${entry.dedupeKey}/favorite`, quiet)).data;
  },
});

/** What the server sent, with the changes it has not got yet on top. */
function applyWaiting(items) {
  let next = items;
  for (const entry of store.queue.getState().items) {
    if (entry.refused) continue;
    next = next.filter(r => r.id !== entry.dedupeKey);
    if (entry.on && entry.recipe) next = [entry.recipe, ...next];
  }
  return next;
}

export const favoriteStore = store;
export const useFavorites = userId => store.useStore(userId);

export function toggleFavorite(recipe) {
  // Before the account is open there is nowhere to keep it.
  if (!recipe?.id || !store.getState().userId) return;
  const items = store.getState().items;
  const on = !items.some(r => r.id === recipe.id);
  store.set({ items: on ? [recipe, ...items] : items.filter(r => r.id !== recipe.id) });
  store.push({ dedupeKey: recipe.id, on, recipe });
  return on;
}
