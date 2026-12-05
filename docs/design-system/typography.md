# Typography

Studysen's design-system text uses **Mona Sans**, defined once in `constants/tokens.ts` (`typography`). NativeWind classes, the React Native Reusables `Text` component and `StyleSheet` code all read that same definition.

## Font selection and licensing

- **Font:** Mona Sans v2.0.27, from <https://github.com/github/mona-sans>.
- **License:** SIL Open Font License 1.1. It allows bundling the font in a commercial app. The license text ships next to the fonts in `assets/fonts/MonaSans/OFL.txt`, and must stay there.
- **Reserved Font Name: "Mona".** The files are bundled **unmodified**. Subsetting, converting or otherwise modifying them would make a "Modified Version", which the license says may not use the name "Mona". So do not subset the files in place. If size ever matters, rename the subset family first.
- **Static files, not the variable font.** React Native has no `fontVariationSettings`. With static files, each weight is a real cut on both platforms.

## Font assets

```
assets/fonts/
├── MonaSans/
│   ├── MonaSans-Regular.ttf     400   140,880 bytes
│   ├── MonaSans-Medium.ttf      500   140,856 bytes
│   ├── MonaSans-SemiBold.ttf    600   142,900 bytes
│   ├── MonaSans-Bold.ttf        700   143,920 bytes
│   ├── MonaSans-ExtraBold.ttf   800   146,228 bytes
│   └── OFL.txt
├── OpenSans-400.ttf             legacy, unused; kept until the migration ends
├── OpenSans-600.ttf
└── OpenSans-700.ttf
```

- **Total for Mona Sans:** 714,784 bytes (about 698 KB). Each file matches the upstream git blob hash at tag `v2.0.27`.
- **Coverage:**
  - All of Latin-1 and Latin Extended-A, including every French accent, `œ`/`Œ`, `«»`, `’`, `…`, `—`, `–`, `€` and `°`.
  - Vietnamese.
- **Not covered:** Greek, Cyrillic, CJK and Arabic. iOS and Android draw those characters in a system fallback font.

## Typography scale

`typography.variants`. Sizes are in points (iOS) or dp (Android), before the system text-size setting is applied.

| Variant | Size | Line height | Weight | Letter spacing |
|---|---:|---:|---:|---:|
| `caption` | 12 | 16 | 400 | 0 |
| `small` | 13 | 18 | 400 | 0 |
| `bodySmall` | 14 | 20 | 400 | 0 |
| `body` | 15 | 22 | 400 | 0 |
| `bodyMedium` | 15 | 22 | 500 | 0 |
| `bodyBold` | 15 | 22 | 700 | 0 |
| `label` | 14 | 20 | 600 | 0 |
| `subtitle` | 16 | 24 | 600 | 0 |
| `title` | 20 | 28 | 700 | 0 |
| `heading` | 24 | 32 | 700 | 0 |
| `display` | 32 | 40 | 800 | -0.5 |
| `hero` | 40 | 48 | 800 | -0.5 |

Two neighbouring sizes such as 14 and 15 are options, not a hierarchy. A screen should use about three sizes, for example `title`, `subtitle` and `body`. Let weight, tone and spacing carry the other distinctions.

## Font weight mapping

expo-font registers the five files as **one family, `MonaSans`**, with one face per weight. `fontWeight` then selects the real file:

| `typography.fontWeight` | Value | NativeWind | File |
|---|---|---|---|
| `regular` | `"400"` | `font-normal` | MonaSans-Regular |
| `medium` | `"500"` | `font-medium` | MonaSans-Medium |
| `semibold` | `"600"` | `font-semibold` | MonaSans-SemiBold |
| `bold` | `"700"` | `font-bold` | MonaSans-Bold |
| `extrabold` | `"800"` | `font-extrabold` | MonaSans-ExtraBold |

- **iOS** reads each face's weight from the file.
- **Android API 29+** builds a multi-face family from the declared weights.
- The family name and weight are the same for NativeWind classes and `StyleSheet` styles: `{ fontFamily: "MonaSans", fontWeight: "700" }` and `font-sans font-bold` draw the same file.

## Font loading strategy

`hooks/useAppFonts.ts`, called by `RootLayout` in `app/_layout.tsx`:

- **Runtime loading of bundled files** through the existing `expo-font` (`useFonts` with a `FontFamilyDefinition`).
  - The files ship inside the app binary or update bundle, so there is no network request and it works offline.
  - No native rebuild is needed.
  - The `expo-font` config plugin (build-time embedding) was not used. It would require a dev-client rebuild and gives no benefit for five small files.
- **Loads once.** expo-font caches loaded families, so remounting the hook does not reload them. The FontAwesome icon font is loaded the same way.
- **Splash screen.** Fonts load **in parallel** with the store initialization. The splash screen stays up until both are done, so text never changes font after the first frame.
- **Failure.** A loading error is logged with `console.warn` and the app continues. Text is drawn in the system font. The previous code threw into the error screen instead.
- **Timeout.** After `FONT_LOAD_TIMEOUT_MS` (3 s), the app starts with the system font rather than staying on the splash screen.
- **Startup measurement.** In development, `[fonts] ready in N ms` is printed to the console.

## Text component API

`components/ui/text.tsx`, the React Native Reusables `Text`, extended rather than replaced.

```ts
<Text
    variant?: TypographyVariant | "default" | "h1" | "h2" | "h3" | "h4" | "p" | "blockquote" | "code" | "lead" | "large" | "muted"
    tone?: "default" | "muted" | "primary" | "destructive" | "success" | "warning" | "info" | "inherit"
    asChild?: boolean
    className?: string
    {...TextProps}   // numberOfLines, onPress, selectable, accessibility props, allowFontScaling...
/>
```

- **Defaults.** `variant="default"` (the `body` style), `tone="default"` (`foreground`), and the Mona Sans family (`font-sans`).
- **Tones** map to semantic colour tokens, so they follow the active theme through the `global.css` variables.
- **Colour priority:**
  1. the default tone;
  2. the variant (for example `muted`);
  3. the colour inherited through `TextClassContext` (Button, Badge, dialogs...);
  4. an explicit `tone`;
  5. `className`.
  Text inside a Button therefore takes the button's foreground colour unless you pass a tone.
- **`tone="inherit"`** sets no colour, so nested text keeps its parent's colour.
- **Headings.** `title`, `heading`, `display` and `hero` get `role="heading"`, as `h1`–`h4` already did.
- **Legacy variants** are unchanged, except `small`, which now follows the scale (13/18/400) instead of `text-sm font-medium leading-none`.
- **`textClassName()`** is exported for testing and for components that need the same class string.

## NativeWind integration

`tailwind.config.js` reads `typography` from `constants/tokens.ts`. Tailwind loads it through Node, or through its built-in `jiti` fallback on Node versions without TypeScript support. Both paths are verified.

- `fontFamily.sans` = `MonaSans`. This is the `font-sans` class.
- `fontSize.<variant>` = `[size, { lineHeight, letterSpacing }]`. These are the `text-caption` … `text-hero` classes.
- `safelist` holds the `text-<variant>` classes, because `text.tsx` builds them from the tokens and Tailwind cannot find them by scanning the source.
- `lib/utils.ts` (`cn`) registers the variant names as font sizes with `tailwind-merge`. Without that, `text-body` is mistaken for a colour, and merging it with `text-foreground` silently drops one of them.

## Accessibility

- **System text size is respected.** Neither `allowFontScaling` nor `maxFontSizeMultiplier` is set globally, so iOS Dynamic Type and Android's font scale apply, and line heights scale with them. Give a container a fixed height only when it can grow with its text.
- **Line height** is at least 1.2 times the size for every variant, which leaves room for accents such as `É`.
- **No variant is below 12 px.**
- **Contrast.** Every tone reaches 4.5:1 on `background` in both themes, as checked by `__tests__/tokens.test.ts`.
- **Long text.** Use `numberOfLines` only for single-line rows. Check a screen at the largest system text size before truncating content that matters.

## Usage

```tsx
import { Text } from "@/components/ui/text";

<Text variant="title">Planning</Text>
<Text variant="bodySmall" tone="muted">Salle B204 · 10:15</Text>
<Text variant="label" tone="success">Synchronisé</Text>
<Button><Text>Valider</Text></Button>          // inherits primary-foreground
<Text variant="body" numberOfLines={2}>{description}</Text>
```

In `StyleSheet` code, read the same tokens:

```ts
import { typography } from "@/constants/tokens";
const { fontSize, lineHeight, fontWeight } = typography.variants.title;
const style = {
    fontFamily: typography.fontFamily.sans,
    fontSize,
    lineHeight,
    fontWeight: typography.fontWeight[fontWeight]
};
```

## Legacy migration

There are 16 files that import `Text` / `Bold` from `components/Texts.tsx`. **Since the screen migration, these components use Mona Sans** (body size 15 by default), and their existing `fontWeight` values select the matching Mona Sans file. Shared StyleSheet components (`Buttons`, `Inputs`, `Modals`, `Page`, `Note`, `PlanningList`, `EventModal`, `NoteModal`) read the scale through `textStyle(variant)` from `constants/tokens.ts`.

1. **New UI** uses `@/components/ui/text` with a variant and a tone.
2. **When a screen is next edited,** replace its legacy `Text` / `Bold` and inline `fontSize` / `fontWeight` with the closest variant, then check the screen at the largest system text size.
3. **Done:** the legacy `Text`, `Bold` and `LoadingText` use Mona Sans. In `StyleSheet` code, prefer `...textStyle("title")` over hard-coded `fontSize` / `fontWeight`.
4. **Remove `assets/fonts/OpenSans-*`** once no legacy consumer needs them. Nothing references them today.

The Android widgets (`react-native-android-widget`) and the iOS widget keep their own system fonts.

## Development showcase

`app/typography-showcase.tsx` shows:

- every variant and weight;
- every tone;
- a theme switch;
- long, wrapped and truncated text;
- French text and grades;
- text inside buttons and badges;
- a 200 % size preview.

Open it with `studysen://typography-showcase` (for example `npx uri-scheme open studysen://typography-showcase --ios`). In production builds it redirects to the home screen, and nothing in the app links to it.

The 200 % preview only enlarges the font size. To check real Dynamic Type or Android font scaling, change the system text size on the device.

## Testing

`npm test -- --watchAll=false`:

- **`__tests__/typography.test.tsx`:**
  - the scale values;
  - that the NativeWind config reads the tokens;
  - weights and font files;
  - variant and tone resolution;
  - prop forwarding;
  - `className` merging;
  - heading roles and accessibility props;
  - French text;
  - Button, Badge and context inheritance;
  - legacy `Texts` components with the theme;
  - a successful font load (one family, five weights, loaded once).
- **`__tests__/fontFallback.test.tsx`:** a native loading failure leads to the system font fallback.
- **`__tests__/fontTimeout.test.tsx`:** stuck loading is released after the timeout.

Only expo-font's native `ExpoFontLoader` is mocked, as the platform boundary. jest-expo's own mock of it lacks `loadFontFamilyAsync`, and expo-font uses a built-in stub in Node. Without the test's mock, a "success" test would really be testing the fallback.

## Known platform limitations

- **Android 9 and earlier (API < 29).** expo-font loads only the default face (Regular), and Android synthesizes the heavier weights. That means faux bold, and medium looks like regular.
- **iOS development builds.** If fonts fail to load, React Native may report `Unrecognized font family 'MonaSans'`. Release builds fall back to the system font.
- **The dev client must include expo-font 58's native module.** If it was built with an older version, `loadFontFamilyAsync` is missing: loading fails and the app uses the system font. Rebuild it with `npm run build-dev` or `npx expo run:ios|android`.
- **Fallback characters.** The narrow no-break space (U+202F, which French `Intl.NumberFormat` uses between thousands, for example `12 345`) and non-Latin scripts are drawn in the system font.
- **Font changes need a JavaScript reload.** expo-font does not reload a family in a running app, so after changing the font files, reload.
