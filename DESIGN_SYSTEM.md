# So7baFit mobile: design system

Every screen takes its look from the theme. The theme is built from the signed-in client's
organization (coach or gym), so a screen never writes a color, a corner or a shadow as a raw
value. Reference screens: **My Workouts** (`screens/workouts/MyWorkoutsScreen.js`) and
**My Nutrition** (`screens/nutrition/MyNutritionScreen.js`).

| Where | What |
| --- | --- |
| `helpers/brandTheme.js` | Pure theme engine: the organization's branding → a full theme. |
| `helpers/theme.js` | `UI` (colors), `RADIUS`, `SPACING`, `SHADOWS`, fonts. Refilled in place when the theme changes. |
| `helpers/NeuRaised.jsx` | Depth: `softStyle()`, `Soft`, `SoftButton`, `WellShade`. Older: `depth()`, `Surface`, `raisedShadow()`. |
| `components/auth/AuthStage.jsx` | The sign-in look (soft 3D on the brand gradient). |

## Colors

Use `UI.*` tokens, never hex values.

- **Surfaces:** `page`, `surface`, `card`, `soft`, `border`, `divider`
- **Text:** `text`, `textSub`, `textMuted`, `textFaint`
- **Brand:** `primary`, `onPrimary`, `secondary`, `accent` and their `Soft`, `Line` and `Ink` tints
- **Status:** `success`, `warning`, `danger`, `info`, each with `Soft`, `Line` and `Ink`
- **Chrome:**
  - header: `headerColors`, `onHeader`
  - nav: `navBackground`, `navActive`, `navInactive`
  - buttons: `buttonColors`, `onButton`
- **Categories (charts and macros):** `catPurple`, `catPink`, `catOrange`, `catTeal`. These separate things, so they do not change with the brand.

For text on a colored fill, use `readableOn(fill)`. It keeps text readable on any brand color.

### Default (platform) blue

The default blue is the web app's blue: primary `#2563eb`, secondary `#0284c7`, accent `#0ea5e9`.
The header gradient is `#3b82f6 → #2563eb → #1d4ed8` (`PLATFORM_HEADER`).

The sign-in email step, a first open, and any screen shown before a coach is known always use
this blue. The splash and the Android icon background use `#2563eb`.

## Corners: `RADIUS`

One scale. The steps follow the organization's border and card radius. The values below are the
defaults.

| Step | Default | | By role | Step |
| --- | --- | --- | --- | --- |
| `xs` | 4 | | `card`: sections and cards on the page | `2xl` |
| `sm` | 6 | | `item`: rows and tiles inside a card | `lg` |
| `md` | 10 | | `field`: text inputs and selects | `lg` |
| `lg` | 16 | | `sheet`: the top of a bottom sheet | `3xl` |
| `xl` | 20 | | `chip`: pills and badges | `full` |
| `2xl` | 24 | | `button` | the organization's button radius |
| `3xl` | 28 | | | |
| `full` | round | | | |

Rules:

- Dots, avatars, circles and pills use `RADIUS.full`.
- A hairline bar (1–3 px high) may keep half its own height.
- A layer that covers its parent (`inset: 0`, `absoluteFill`) uses the **same** radius as the parent.
- A one-off size that must scale with the brand uses `corner(n)`, where 16 is the size as designed.

## Depth: three levels

| Level | Use it for | How it looks |
| --- | --- | --- |
| **raised** | Something on the page: cards, sections, sheets, the tab bar, a primary control. | A light edge and one soft shadow down toward the end. |
| **pressed** | Something sunk into its surface: text fields, wells, tracks, the chosen item of a segmented control. | A slightly deeper fill and a border, no shadow. |
| **flat** | Something inside a raised surface: rows, chips, small tiles. | A border only. |

```js
import { depth, Surface, raisedShadow } from '../helpers/NeuRaised';

<Surface level="raised" radius={RADIUS.card}>…</Surface>
style={depth('pressed', { bg: UI.card, radius: RADIUS.field })}
style={{ backgroundColor: X, borderRadius: RADIUS.item, ...raisedShadow() }}  // own fill/border
```

- With the older `depth()` helpers, whatever sits inside a raised card is flat.
- A colored shadow is only for a filled control (a primary button, an active chip). Use `SHADOWS.tint(color)` for it. `SHADOWS.glow(color)` is for the one thing on a screen that should pull the eye.
- On Android, elevation on a see-through fill draws a dark block, so glass surfaces get no shadow.
- The organization's card style wins. With `flat` or `outlined` cards, nothing is raised.
- Older code calls `neuRaisedStyle(bg, strength, radius)` and `neuInsetStyle(bg, radius)`. A strength of 0.8 or more is raised and anything weaker is flat. The inset style is pressed.

## Soft 3D: the pattern for new and redesigned screens

```js
import { Soft, SoftButton, WellShade, softStyle } from '../helpers/NeuRaised';

<Soft radius={RADIUS.card}>…</Soft>                  // raised
<Soft up={false} radius={RADIUS.field}>…</Soft>      // pressed in
<SoftButton selected={on} onPress={…}>…</SoftButton> // sinks while held and while selected
```

- `on` says what it sits on: `surface`, `header` (the brand gradient), `photo` or `brand`. `size` (`sm`, `md`, `lg`) sets how far the shadow reaches.
- A card is raised. Wells, tracks and chosen items inside it are pressed, and small buttons inside it are raised with `size="sm"`.
- The thin light and dark rims have **no blur**. A blurred rim on a large card is redrawn on every scroll frame on Android and makes scrolling slow.
- Below Android 10 there are no soft shadows, so `softStyle` uses a border.
- A horizontal `ScrollView` clips shadows. Use `HScroll`, or leave padding around its content.

Shared parts:

| Part | Use it for |
| --- | --- |
| `ScreenHeader`, `HeaderButton` | The header card and its buttons |
| `DayTabs` | Days of the week |
| `SoftSheet` | Every bottom sheet |
| `SoftAlert` (`Alert.alert`) | Every question or message in a box; the same call as React Native's Alert |
| `SoftControls` | Chips, setting rows, cards and the main/quiet button of forms |
| `StateView`, `LoadErrorView` | Empty and error states |
| `useBarSpace()` | Space under the content for the floating bar |

## Data that works offline

My Nutrition is the reference.

- `helpers/draftQueue.js` keeps changes that are not sent yet, on the phone and for one user. `screens/nutrition/nutritionStore.js` holds the saved plan and logs, and does the sending.
- A change goes into the queue first, then to the server. Server data never replaces a change that is still waiting.
- Read and write saved data by user id (`UserStorage.getItemOf`, `setItemOf`), so no one sees another user's data on the same phone.

## Spacing and type

- `SPACING[1…12]` is a 4-point scale: 4, 8, 12, 16, 20, 24, 28, 32, 40, 48.
- Fonts come from `getFont(weight, isRTL)` and `getFontObject()`. Arabic and Latin each have their own family from the brand.
- Use start and end (`marginStart`, `end`) rather than left and right, so a screen works in RTL and LTR. Every string lives in `locales/ar.json` and `locales/en.json`.

## Motion

- Use Reanimated, and respect `useReducedMotion()`: with Reduce Motion on, motion becomes a fade or nothing.
- Startup (`components/startup/BarbellLoader.jsx`):
  1. The plates load onto the bar while the app gets ready.
  2. The bar lifts and leaves.
  3. The gradient fades only once the next screen is drawn.
- After 10 s the loader shows a slow-loading message and a Retry button.

## Out of scope

- `screens/whatsapp/*` copies the web app's WhatsApp-style inbox on purpose (`waTheme.js`).
- `screens/money/MoneyScreen.js` is not in the navigator.
