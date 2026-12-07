# Theming

Studysen supports three theme preferences: `system` (the default, follows the phone), `light` and `dark`. Light mode has a `#FFFFFF` background and dark mode a very dark grey `#16181C` background (softer than pure black). Every colour comes from the design tokens described in [tokens.md](./tokens.md).

## Architecture

```
stores/settingsStore.ts      settings.theme: ThemePreference   ← the only theme state
        │  (persisted with the other settings under the "settings" key)
        ▼
providers/ThemeProvider.tsx  resolveTheme(preference, OS scheme) → ResolvedTheme
        │  syncs NativeWind, StatusBar, SystemUI, navigation theme
        ▼
useTheme()                   preference, resolvedTheme, isDark, isReady, tokens, colors, setTheme
useColors() / useColorScheme_()   legacy hooks, now thin wrappers over useTheme()
```

- `ThemePreference` = `"light" | "dark" | "system"`. This is what the user chose.
- `ResolvedTheme` = `"light" | "dark"`. This is what is on screen.
- There is no second theme store. `setTheme` writes `settings.theme` through the existing `setSettings`. The Settings screen's theme picker (`ThemeModal`) still calls `setSettings("theme", …)` directly, and both paths write the same state.

## Resolution rules

| Preference | OS light | OS dark |
|---|---|---|
| `light` | light | light |
| `dark` | dark | dark |
| `system` | light | dark |

- An explicit `light` or `dark` preference is never overridden by OS appearance changes.
- In `system` mode, the app follows OS changes live, through React Native's `useColorScheme`.
- An unknown OS value (`null`) resolves to light.

## Preference lifecycle

1. **Start-up.** `RootLayout` keeps the splash screen visible while `initializeSettingsStore()` restores the settings.
2. **Restoration.** The stored `settings` object is merged over the defaults, and theme validation happens here:
   - A missing, invalid or corrupted `theme` becomes `system`.
   - **One-time migration (`themeVersion` 2).** Settings saved without `themeVersion: 2` are switched to `system` once and saved back. Before version 2 the default was `light`, and the login screen saved it with the other settings, so the app could not tell a deliberate choice from the default. After the migration, a choice made in Profil > Thème is kept.
   - A corrupted value that is not an object (a number, an array, or unparsable JSON) is ignored, and every setting falls back to its default.
   - All other settings are kept.
3. **Ready.** `isLoaded` is set to `true` in a `finally` block, so a storage failure never blocks start-up.
   - `ThemeProvider` renders `null` until then.
   - `RootLayoutNav` hides the splash screen when it mounts, which happens after the theme is applied.
4. **Change.** `setTheme(preference)` updates the store immediately, so every consumer re-renders, and saves the value in the background. A failed write is logged, and the change still applies for the current session.

The theme preference is a non-sensitive enum stored in AsyncStorage (or the Tauri store on desktop) together with the other settings. No new storage key is introduced.

## Provider hierarchy

```tsx
<ThemeProvider>                    // providers/ThemeProvider.tsx, mounted in app/_layout.tsx
  <ThemeContext.Provider>
    <NavigationThemeProvider value={NAV_THEME[resolvedTheme]}>
      <StatusBar />                // style follows resolvedTheme
      <RootLayoutNav>              // Stack + <PortalHost />
```

`PortalHost` is inside the provider. Portal content (React Native Reusables dialogs, dropdown menus and popovers) and React Native `Modal`s (bottom sheets, `components/Modals.tsx`) therefore read the same context.

## Integrations

| Surface | How it follows the theme |
|---|---|
| NativeWind / React Native Reusables | `colorScheme.set(preference)` toggles `.dark:root` in `global.css`. On native, NativeWind applies it through `Appearance.setColorScheme`; `"system"` becomes `"unspecified"` on React Native ≥ 0.82. |
| StyleSheet components | `useColors()` / `useTheme().colors` |
| Expo Router navigation | `NAV_THEME[resolvedTheme]` from `lib/theme.ts`, derived from the tokens |
| Status bar | `expo-status-bar`: `dark` content in light mode, `light` content in dark mode |
| Native root background | `expo-system-ui` `setBackgroundColorAsync(colors.background)` |
| Bottom sheets (`components/Sheet.tsx`) | `useColors().card` for the sheet background |
| Modal overlays | A black scrim that intentionally stays the same in both themes |
| Dialogs, dropdowns, popovers | NativeWind classes (`bg-popover`, `bg-background`, `border-border`) |
| Android widgets | Read `Appearance` directly. While the app is running, this reflects an explicit preference. |
| iOS widget | Uses SwiftUI system colours, so it follows the OS appearance only |

## Usage

```tsx
import { useTheme } from "@/providers/ThemeProvider";

function ThemeRow() {
    const { colors, isDark, preference, setTheme, tokens } = useTheme();
    return (
        <Pressable
            onPress={() => setTheme(isDark ? "light" : "dark")}
            style={{
                minHeight: tokens.dimensions.touchTarget.ios,
                paddingHorizontal: tokens.spacing[4],
                backgroundColor: colors.background,
                borderBottomWidth: tokens.dimensions.borderWidth.thin,
                borderColor: colors.border
            }}
        >
            <Text style={{ color: colors.foreground }}>Thème : {preference}</Text>
        </Pressable>
    );
}
```

With NativeWind, no hook is needed:

```tsx
<View className="bg-background border-b border-border">
    <Text className="text-foreground">Planning</Text>
</View>
```

## Legacy migration

- `useColors()` and `useColorScheme_()` keep their signatures and return the same `Light` / `Dark` objects. Existing screens need no changes.
- Both hooks now read `useTheme()`, so they must be called inside `<ThemeProvider>`. Every route already is.
- For new code, use `useTheme().colors` (semantic names) or NativeWind classes. Replace `useColors()` when a screen is next edited, following the alias mapping in [tokens.md](./tokens.md#migration-strategy).

## Testing

`__tests__/themeProvider.test.tsx` renders the real `ThemeProvider`, settings store and storage layer with React Native Testing Library. Only two things are simulated:

- **OS appearance.** `react-native/Libraries/Utilities/useColorScheme` is mocked with an external store, so tests can emit appearance changes.
- **The native calls that tests can't run.** AsyncStorage uses its official Jest mock, and `expo-system-ui` is replaced by a spy.

The tests cover:

- the light default;
- switching in both directions;
- `system` light and dark;
- live OS changes, and OS changes ignored for an explicit preference;
- restoring a saved preference;
- invalid and corrupted values;
- storage read and write failures;
- the token palette and the NativeWind / SystemUI sync;
- consumer re-renders;
- legacy `useColors`;
- the render gate before initialization.

Token parity lives in `tokens.test.ts` and `themeConsumers.test.ts`.

Run: `npm test -- --watchAll=false`.

## Accent color

Users pick an accent color in **Réglages → Couleur d'accentuation**: `neutral` (default, the reference black and white palette), `red`, `orange`, `green`, `teal`, `blue`, `indigo`, `purple` or `pink`. It is stored as `settings.accentColor` and invalid stored values fall back to `neutral`.

- `constants/tokens.ts` → `accents` gives each accent its own light and dark values for `primary`, `primaryForeground` and `ring` only. `accentPalette(scheme, accent)` returns the palette with the accent applied; `ThemeProvider` exposes it as `useTheme().colors` (and `accentColor`).
- NativeWind classes (`bg-primary`, `text-primary`, `ring`) follow the accent through `vars()` on a root `View` rendered by `ThemeProvider`. That view is always rendered so changing the accent never remounts the app.
- The navigation theme and the legacy `useColors()` also read the accented `primary`.
- The active dock tab uses `primary`, so it takes the accent color; with `neutral` it matches the text color.
- `tokens.test.ts` checks that every accent keeps readable text on a filled button and on the background, in both themes.

## Known platform limitations

- **NativeWind and inactive apps (worked around).** `react-native-css-interop` 0.2.7 ignores appearance changes while the app is not `active`, for example when dark mode is toggled from Control Center. Text styled with classes then changed after the backgrounds driven by `useColors()`. In `system` mode, `ThemeProvider` therefore pushes the resolved theme into NativeWind's internal `systemColorScheme` (`react-native-css-interop/dist/runtime/native/appearance-observables`) in the same render. This uses an internal path, so re-check it when NativeWind is upgraded; `themeProvider.test.tsx` fails if the sync breaks.

- **Splash screen.** The native splash background is fixed at `#ffffff` in `app.json`. Native code runs before JavaScript can read the stored preference, so a dark-mode user sees a white splash before the dark app. Adding `"dark": { "backgroundColor": "#000000" }` to the `expo-splash-screen` plugin would follow the *OS* appearance instead, which is closer for `system` users but wrong for users with an explicit light preference.
- **App-wide `Appearance` override.** An explicit preference sets `Appearance` for the whole app through NativeWind. Native pickers, alerts and the keyboard follow the user's choice, and `Appearance.getColorScheme()` returns the override, not the OS value, until the preference returns to `system`.
- **iOS widget** follows the OS appearance only, not the in-app preference.
- **Android widgets** read `Appearance` in the widget task. When the app process is not running, they follow the OS appearance.
