/**
 * Texts an organization can write itself, and the dictionary entries they replace.
 * An empty one keeps the app's own wording in that language.
 */
export const BRAND_TEXT_PATHS = {
  welcomeTitle: 'auth.heroTitle',
  welcomeSubtitle: 'auth.heroSubtitle',
  loginTitle: 'auth.welcomeBack',
  loginButton: 'auth.signInButton',
  loginHelp: 'auth.noAccountCoach',
  homeWelcome: 'MyWorkouts.subtitle',
  emptyWorkouts: 'MyWorkouts.noPlan',
  emptyWorkoutsHint: 'MyWorkouts.noPlanHint',
  emptyMeals: 'MyNutrition.noMeals',
  emptyRecipes: 'Recipes.emptyTitle',
  emptyReminders: 'reminders.empty.title',
  emptyChat: 'chat.list.empty',
  emptyNotifications: 'notifications.empty',
};

/** One text, two places: no plan at all, and a plan day without meals. */
const ALSO = { emptyMeals: 'MyNutrition.notFoundTitle' };

/** { ar: { 'auth.welcomeBack': '…' }, en: { … } } */
export function textOverrides(texts = {}) {
  const out = {};
  for (const lang of ['ar', 'en']) {
    out[lang] = {};
    for (const [key, path] of Object.entries(BRAND_TEXT_PATHS)) {
      const text = texts?.[lang]?.[key];
      if (!text) continue;
      out[lang][path] = text;
      if (ALSO[key]) out[lang][ALSO[key]] = text;
    }
  }
  return out;
}
