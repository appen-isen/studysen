# Design tokens

Studysen's design tokens live in one typed file, [`constants/tokens.ts`](../../constants/tokens.ts). The visual reference is a monochrome, Twitter-style UI: a white background in light mode, pure black in dark mode, monochrome primary actions, rounded buttons, circular avatars, thin separators and minimal shadows.

## Architecture

```
constants/tokens.ts          source of truth (no React Native imports)
 ├── constants/Colors.ts     legacy palette read by useColors() (Light / Dark)
 │    └── constants/Styles.ts   getCardStyle()
 ├── lib/theme.ts            THEME (React Native Reusables) + NAV_THEME (navigation)
 ├── widgets/android/theme.ts  Android home-screen widgets
 └── global.css              CSS variables for NativeWind (mirror, checked by tests)
      └── tailwind.config.js    bg-background, text-muted-foreground, ...
```

- `tokens.ts` has no runtime dependencies, so components, the Android widget headless task and Jest can all import it.
- CSS cannot import TypeScript, so `global.css` repeats the colour values as `R G B` channels. `__tests__/tokens.test.ts` parses `global.css` and fails if a variable differs from its token. Never change a colour in only one of the two files.
- `tailwind.config.js` maps each semantic token to `rgb(var(--token))`, and `__tests__/themeConsumers.test.ts` checks that mapping.
- The iOS widget (`targets/widget`) uses SwiftUI system colours (`.background`, `.secondary`), which already follow light and dark mode. It does not read these tokens.

## Token groups

| Group | Export | Notes |
|---|---|---|
| Primitive colours | `primitives` | Raw hex values. Components must not use them directly. |
| Semantic colours | `palettes.light`, `palettes.dark` (`SemanticColors`) | Named by role, following the shadcn / React Native Reusables contract. |
| Typography | `typography` | Mona Sans family, the five weights, letter spacing and the 12 text variants. See [typography.md](./typography.md). |
| Spacing | `spacing` | 4-unit scale, the same as Tailwind's default (`p-4` = 16 px). |
| Border radii | `radius` | `lg` = `--radius` (16 px). Use `full` for buttons and avatars. |
| Component dimensions | `dimensions` | Touch targets, control heights, icon and avatar sizes, border widths. |
| Elevation | `elevation` | `none`, `sm`, `md`. Can be spread directly into a `StyleSheet` style. |
| Animation durations | `duration` | In ms. |
| Z-index levels | `zIndex` | base < dropdown < sticky < overlay < modal < toast. |
| Accessibility | `accessibility` | Minimum contrast ratios, touch target and font size. |

### Core colours

| Role | Light | Dark |
|---|---|---|
| `background` | `#FFFFFF` | `#16181C` |
| `foreground` | `#0F1419` | `#E7E9EA` |
| `surface` / `card` / `muted` | `#F7F9F9` | `#202327` |
| `primary` | `#0F1419` | `#EFF3F4` |
| `primaryForeground` | `#FFFFFF` | `#0F1419` |
| `mutedForeground` | `#536471` | `#8B98A5` |
| `border` | `#EFF3F4` | `#2F3336` |
| `input` | `#7C8A96` | `#7C8A96` |
| `destructive` / `error` | `#DC2626` | `#F87171` |
| `success` | `#15803D` | `#4ADE80` |
| `warning` | `#B45309` | `#FBBF24` |
| `info` | `#0369A1` | `#1D9BF0` |
| `brand` | `#E30613` | `#E30613` |

## Naming conventions

- Name a token for its **role**, never for how it looks (`mutedForeground`, not `gray`).
- Use camelCase in TypeScript and kebab-case in CSS and Tailwind: `mutedForeground` becomes `--muted-foreground` and `text-muted-foreground`.
- A `xxxForeground` token is the text or icon colour used on top of `xxx`.
- When a new job needs a colour, add a new semantic token. Do not borrow one from another role because the value happens to match. For example, `input` and `border` are separate tokens because input outlines need 3:1 contrast and decorative separators do not.
- Legacy keys in `constants/Colors.ts` (`black`, `gray`, `light`, `contrast`, ...) are compatibility aliases only. Don't use them in new code.

## Usage

NativeWind / React Native Reusables:

```tsx
<View className="bg-background border-b border-border px-4 py-3">
    <Text className="text-foreground text-base font-semibold">Planning</Text>
    <Text className="text-muted-foreground text-sm">Aujourd'hui</Text>
</View>
```

StyleSheet with the active theme:

```tsx
import useColors from "@/hooks/useColors";
import { dimensions, radius, spacing } from "@/constants/tokens";

const colors = useColors();
<Pressable
    style={{
        minHeight: dimensions.controlHeight.md,
        paddingHorizontal: spacing[4],
        borderRadius: radius.full,
        backgroundColor: colors.primary
    }}
/>;
```

Outside React (widgets, utilities), read a palette directly:

```ts
import { palettes } from "@/constants/tokens";
const { background, foreground } = palettes.dark;
```

## Accessibility requirements

These are enforced by `__tests__/tokens.test.ts`:

- Text pairs (`foreground`/`background`, `mutedForeground`/`muted`, every `xxxForeground`/`xxx`, and `error`/`success` on `background`) have at least **4.5:1** contrast in both themes.
- `warning` and `info` reach 4.5:1 on `background` and `surface`. Light `info` is `#0369A1` because Twitter blue `#1D9BF0` is only 3.0:1 on white; dark mode uses `#1D9BF0` (7.0:1 on black).
- `brand` (ISEN red) is for the logo and illustrations only, never for actions or body text. It reaches 3:1 on `background` in both themes (about 4.9:1 on white, 4.3:1 on black).
- Interactive boundaries (`primary`, `input`, `ring` and `destructive` on `background`) have at least **3:1** contrast.
- Interactive dimensions are at least **44 pt**. Android's 48 dp is exposed as `dimensions.touchTarget.android`. Smaller visual controls must use `hitSlop` to reach the minimum.
- No text variant is below **12 px**, and every line height is at least 1.2 times its font size.
- Light and dark palettes expose exactly the same keys, and every value is an uppercase `#RRGGBB` taken from `primitives`.

Known gap: the React Native Reusables `button` `destructive` variant draws `text-white` on `destructive`. In dark mode that is `#FFFFFF` on `#F87171` (2.8:1). The component should use `text-destructive-foreground`. This is left unchanged here because `components/ui` is generated code that no screen uses yet.

## Typography

Typography tokens, font loading and the `Text` component are documented in [typography.md](./typography.md).

## Cards

`getCardStyle()` (`constants/Styles.ts`) draws a card on the screen `background` with a thin `border` and `radius.lg`, rather than a grey `surface` fill. `surface` is kept for pills, chips and selected rows.

## Migration strategy

The migration is incremental and non-destructive:

1. **Done:** `tokens.ts` is the source of truth. `Colors.ts`, `Styles.ts`, `lib/theme.ts` and the Android widget theme derive from it, so every existing consumer keeps its API and values.
2. **New code** uses semantic tokens (`useColors().foreground`, `text-muted-foreground`) rather than legacy aliases (`colors.black`, `colors.gray`).
3. **When a screen is next edited,** replace its legacy aliases with semantic names (`black` → `foreground`, `gray`/`darkGray` → `muted`, `light` → `surface`, `lightGray` → `border`) and its literal sizes with `spacing`, `radius` and `dimensions`.
4. **Once no legacy alias is used,** remove `createPalette`'s aliases from `Colors.ts`.

To roll back, revert the commit. The token values are identical to the palette that was in place before, apart from the new `input` value.
