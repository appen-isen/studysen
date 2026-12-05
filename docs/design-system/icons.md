# Icons

Studysen uses one icon set, defined in [`components/icons.tsx`](../../components/icons.tsx). Each icon has a **role name**, never a shape name. The glyphs come from Lucide (rounded 2 pt stroke), the same library React Native Reusables uses.

## The set

| Name | Label | Lucide glyph | Fills when active |
|---|---|---|---|
| `home` | Accueil | `House` | yes |
| `explore` | Explorer | `Search` | — |
| `school` | Scolarité | `GraduationCap` | yes |
| `notifications` | Notifications | `Bell` | yes |
| `messages` | Messagerie | `Mail` | — |
| `create` | Créer | `Plus` | — |
| `like` | J'aime | `Heart` | yes |
| `repost` | Partager | `Repeat2` | — |
| `save` | Enregistrer | `Bookmark` | yes |
| `share` | Partager | `Share2` | — |
| `settings` | Paramètres | `Settings` | — |
| `help` | Aide | `CircleQuestionMark` | — |
| `logout` | Déconnexion | `LogOut` | — |
| `more` | Plus | `Ellipsis` | — |
| `profile` | Profil | `User` | yes |
| `about` | À propos | `Info` | — |
| `theme` | Thème | `SunMoon` | — |
| `location` | Campus | `MapPin` | — |
| `calendar` | Année scolaire | `CalendarDays` | — |

Line icons (search, plus, arrows, ellipsis…) stay outlined even with `filled`, because a filled version would be unreadable.

## Usage

```tsx
import { AppIcon, APP_ICON_LABELS } from "@/components/icons";

<AppIcon name="notifications" />                       // 24 pt, theme foreground, decorative
<AppIcon name="home" filled color={colors.foreground} /> // active state
<AppIcon name="logout" size={20} color={colors.error} />

// Icon-only button: the label goes on the button
<Pressable accessibilityRole="button" accessibilityLabel={APP_ICON_LABELS.logout}>
    <AppIcon name="logout" />
</Pressable>
```

To pass the icon to a component that expects a Lucide component, such as the RNR `Icon` or the home screen's `EmptyRow`, use `APP_ICONS.school`.

## Rules

- **Size:** use 24 pt in the tab bar and 20 pt in buttons and rows.
- **Colour:** use `foreground` by default, `muted` for inactive tabs, and `error` for sign-out.
- **Filled state:** reserve `filled` for state (the active tab, a liked or saved post), never decoration.
- **Accessibility:** an icon is decorative by default. An icon-only button must carry an `accessibilityLabel`.
- **Touch targets:** the touch target is the button's, at least 44 pt, not the icon's.
- **New icons:** add the role to `APP_ICONS` and `APP_ICON_LABELS`. Don't import Lucide directly into a screen for an icon the set covers.

## Where it is used

- **Tab bar:**
  - Accueil `home`, Cours `school`, Clubs `explore`. Profil left the dock: it opens from the side panel (home avatar).
  - The active tab has a filled icon, a bold label and an underline.
  - The Clubs "new posts" dot uses the `brand` colour with a ring.
- **Side panel:** `profile` and `school` at the top (large, like X); `notifications`, `help` and `about` at the bottom.
- **Profil:**
  - sign-out uses `logout`;
  - the setting rows use `notifications`, `help` and `settings`;
  - the « Mes notes » card uses `school`.
- **Accueil:** the "no grades" empty state uses `school`.

The login logo stays the filled Material Community Icons `school`, as on the mockup. The other screens' Material Icons (back arrows, subject icons, the theme picker) have no equivalent in the set yet.
