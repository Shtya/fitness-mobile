import assert from 'node:assert/strict';
import { test } from 'node:test';
import { absoluteUrl, buildTheme, contrastRatio, DEFAULT_BUNDLE, isHex, normalizeBundle, PLATFORM_HEADER, resolveMode, themeKeyOf, withAlpha } from './brandTheme.js';

const brand = branding => normalizeBundle({ tenant: { id: 't' }, branding }).branding;

test('no branding at all gives the complete platform look', () => {
  for (const nothing of [undefined, null, {}, 'x', { branding: [] }]) {
    const { branding } = normalizeBundle(nothing);
    assert.equal(branding.appName, 'So7baFit');
    assert.deepEqual(branding.colors, DEFAULT_BUNDLE.branding.colors);
    assert.deepEqual(branding.navigation, DEFAULT_BUNDLE.branding.navigation);
  }
});

test('partial branding keeps its own values and fills the rest', () => {
  const b = brand({ appName: 'Titan Gym', colors: { primary: '#B91C1C' }, radius: { card: 4 } });
  assert.equal(b.appName, 'Titan Gym');
  assert.equal(b.companyName, 'Titan Gym');
  assert.equal(b.colors.primary, '#b91c1c');
  assert.equal(b.colors.background, DEFAULT_BUNDLE.branding.colors.background);
  assert.deepEqual(b.radius, { border: 10, button: 12, card: 4 });
});

test('every invalid value falls back on its own', () => {
  const b = brand({
    appName: '   ', themeMode: 'neon', colors: { primary: 'red', secondary: '#12', accent: 5 }, radius: { card: -3, button: 'x' },
    typography: { fontFamily: 'Comic Sans', arabicFontFamily: null }, style: { button: 'zig' }, logoLightUrl: 'javascript:alert(1)', contact: { instagram: 'file:///etc' },
  });
  const d = DEFAULT_BUNDLE.branding;
  assert.equal(b.appName, d.appName);
  assert.equal(b.themeMode, 'light');
  assert.equal(b.colors.primary, d.colors.primary);
  assert.equal(b.colors.secondary, d.colors.secondary);
  assert.deepEqual(b.radius, d.radius);
  assert.deepEqual(b.typography, d.typography);
  assert.equal(b.style.button, d.style.button);
  assert.equal(b.logoLightUrl, null);
  assert.equal(b.contact.instagram, null);
});

test('one organization leaves nothing behind for the next', () => {
  const a = brand({ appName: 'A', tagline: 'a', supportPhone: '+201', logoLightUrl: 'https://x/a.png', texts: { ar: { welcomeTitle: 'أ' } } });
  const b = brand({ appName: 'B' });
  assert.equal(a.texts.ar.welcomeTitle, 'أ');
  assert.equal(b.tagline, null);
  assert.equal(b.supportPhone, null);
  assert.equal(b.logoLightUrl, null);
  assert.deepEqual(b.texts, { ar: {}, en: {} });
});

test('uploaded files get the full server address', () => {
  assert.equal(absoluteUrl('/uploads/a.png', 'https://api.test/'), 'https://api.test/uploads/a.png');
  assert.equal(absoluteUrl('https://cdn.test/a.png', 'https://api.test'), 'https://cdn.test/a.png');
  assert.equal(absoluteUrl('a.png', 'https://api.test'), null);
});

test('navigation ignores unknown keys, keeps order, and can never lock a client out', () => {
  const { tabs, menu } = brand({
    navigation: {
      tabs: [{ key: 'Chat', visible: true }, { key: 'Admin', visible: true }, { key: 'MyWorkouts', visible: false }, { key: 'Workspace', visible: false }, { key: 'MyNutrition', visible: false }],
      menu: [{ key: 'MyProfile', visible: false }],
    },
  }).navigation;
  assert.deepEqual(tabs.map(x => x.key), ['Chat', 'MyWorkouts', 'Workspace', 'MyNutrition']);
  assert.equal(tabs.filter(x => x.visible).length, 2);
  assert.deepEqual(menu[0], { key: 'MyProfile', visible: true });
  assert.equal(menu.length, 9);
});

test('mode follows the setting, and the phone only for "system"', () => {
  assert.equal(resolveMode('system', 'dark'), 'dark');
  assert.equal(resolveMode('system', null), 'light');
  assert.equal(resolveMode('light', 'dark'), 'light');
  assert.equal(resolveMode('dark', 'light'), 'dark');
});

test('default light and dark themes are complete and readable', () => {
  for (const mode of ['light', 'dark']) {
    const t = buildTheme(DEFAULT_BUNDLE.branding, mode);
    for (const key of ['background', 'surface', 'card', 'text', 'textSub', 'textMuted', 'border', 'primary', 'secondary', 'soft', 'inverse', 'loadingBackground']) assert.ok(isHex(t[key]), `${mode} ${key}`);
    assert.ok(contrastRatio(t.text, t.card) >= 7, mode);
    assert.ok(contrastRatio(t.textSub, t.card) >= 4.5, mode);
    assert.ok(contrastRatio(t.primaryScale.ink, t.card) >= 4.5, mode);
    assert.ok(contrastRatio(t.button.text, t.button.colors[0]) >= 3, mode);
  }
});

test('automatic colors follow the primary until the organization sets them', () => {
  const auto = buildTheme(brand({ colors: { primary: '#7c3aed' } }));
  assert.equal(auto.header.colors[0], '#7c3aed');
  assert.equal(auto.nav.active, '#7c3aed');
  assert.equal(auto.button.background, '#7c3aed');
  const own = buildTheme(brand({ colors: { primary: '#7c3aed', headerFrom: '#111111', navActive: '#222222', buttonBackground: '#333333' } }));
  assert.equal(own.header.colors[0], '#111111');
  assert.equal(own.nav.active, '#222222');
  assert.equal(own.button.background, '#333333');
});

test('button styles and shadow levels change the theme', () => {
  const t = style => buildTheme(brand({ style }));
  assert.equal(new Set(t({ button: 'solid' }).button.colors).size, 1);
  assert.equal(new Set(t({ button: 'gradient' }).button.colors).size, 2);
  assert.equal(t({ button: 'outline' }).button.borderWidth, 1.5);
  assert.equal(t({ shadow: 'none' }).shadow, 0);
});

test('the theme key changes with the look and only then', () => {
  const a = brand({ colors: { primary: '#111111' } });
  assert.equal(themeKeyOf(a, 'light'), themeKeyOf(brand({ colors: { primary: '#111111' } }), 'light'));
  assert.notEqual(themeKeyOf(a, 'light'), themeKeyOf(a, 'dark'));
  assert.notEqual(themeKeyOf(a, 'light'), themeKeyOf(brand({ colors: { primary: '#111112' } }), 'light'));
});

test('short hex works everywhere and non-hex passes through withAlpha', () => {
  assert.equal(brand({ colors: { primary: '#abc' } }).colors.primary, '#aabbcc');
  assert.equal(withAlpha('#ffffff', 0.5), 'rgba(255,255,255,0.5)');
  assert.equal(withAlpha('transparent', 0.5), 'transparent');
});

test('a text written by the organization reaches every place that shows it', async () => {
  const { textOverrides } = await import('./brandTexts.js');
  assert.deepEqual(textOverrides({ ar: { emptyMeals: 'قريبًا', loginTitle: '' }, en: null }), {
    ar: { 'MyNutrition.noMeals': 'قريبًا', 'MyNutrition.notFoundTitle': 'قريبًا' },
    en: {},
  });
});

test('the platform blue uses the web dashboard gradient; a coach brand keeps its own', () => {
  for (const mode of ['light', 'dark']) {
    assert.deepEqual(buildTheme(DEFAULT_BUNDLE.branding, mode).header.colors, PLATFORM_HEADER);
  }
  const red = buildTheme(brand({ colors: { primary: '#b91c1c' } })).header.colors;
  assert.equal(red[0], '#b91c1c');
  const ownHeader = buildTheme(brand({ colors: { headerFrom: '#111111' } })).header.colors;
  assert.equal(ownHeader[0], '#111111');
});
