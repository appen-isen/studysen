import {
    APP_ICON_LABELS,
    APP_ICONS,
    AppIcon,
    type AppIconName
} from "@/components/icons";
import { palettes } from "@/constants/tokens";
import { ThemeProvider } from "@/providers/ThemeProvider";
import useSettingsStore from "@/stores/settingsStore";
import { render } from "@testing-library/react-native";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));

// Planche "Icônes principales" de la maquette
const SHEET: [AppIconName, string][] = [
    ["home", "Accueil"],
    ["clubs", "Clubs"],
    ["school", "Scolarité"],
    ["notifications", "Notifications"],
    ["messages", "Messagerie"],
    ["create", "Créer"],
    ["like", "J'aime"],
    ["repost", "Partager"],
    ["save", "Enregistrer"],
    ["share", "Partager"],
    ["settings", "Paramètres"],
    ["help", "Aide"],
    ["logout", "Déconnexion"],
    ["more", "Plus"],
    ["profile", "Profil"],
    // Ajoutées pour le panneau latéral
    ["about", "À propos"],
    ["theme", "Thème"],
    // Ajoutées pour la page Profil
    ["location", "Campus"],
    ["calendar", "Année scolaire"],
    // Ajoutées pour la bascule de thème du panneau latéral
    ["light", "Thème clair"],
    ["dark", "Thème sombre"],
    // Ajoutée pour la page Mes indisponibilités
    ["unavailability", "Indisponibilités"],
    // Ajoutée pour le choix du campus (Clubs)
    ["city", "Ville"],
    // Ajoutée pour la page Moi à l'international
    ["international", "International"],
    // Ajoutée pour le bouton de mise à jour du panneau latéral
    ["update", "Mise à jour"],
    ["news", "Nouveautés"]
];

const initialState = useSettingsStore.getState();
beforeEach(() =>
    useSettingsStore.setState({ ...initialState, isLoaded: true }, true)
);

async function renderIcon(props: React.ComponentProps<typeof AppIcon>) {
    const view = await render(
        <ThemeProvider>
            <AppIcon {...props} />
        </ThemeProvider>
    );
    // ThemeProvider enveloppe l'app dans une vue (variables de la couleur d'accentuation)
    const root = view.toJSON() as { children?: unknown[] } | null;
    return (root?.children?.[0] ?? null) as {
        props: Record<string, unknown>;
    } | null;
}

describe("icon set", () => {
    it("defines the icons of the sheet (plus À propos), with their French labels", () => {
        expect(Object.keys(APP_ICONS).sort()).toEqual(
            SHEET.map(([n]) => n).sort()
        );
        for (const [name, label] of SHEET) {
            expect(APP_ICON_LABELS[name]).toBe(label);
            expect(APP_ICONS[name]).toBeDefined();
        }
    });

    it("maps every name to a distinct glyph", () => {
        expect(new Set(Object.values(APP_ICONS)).size).toBe(SHEET.length);
    });
});

describe("AppIcon", () => {
    it("renders an outline in the theme foreground by default", async () => {
        const svg = await renderIcon({ name: "home" });
        expect(svg?.props).toMatchObject({ stroke: palettes.light.foreground });
        expect(JSON.stringify(svg)).not.toContain(
            `"fill":"${palettes.light.foreground}"`
        );
    });

    it("fills fillable icons in the active state", async () => {
        const svg = await renderIcon({
            name: "home",
            filled: true,
            color: "#123456"
        });
        expect(JSON.stringify(svg)).toContain('"fill":"#123456"');
    });

    it("keeps line icons outlined even when filled is requested", async () => {
        const svg = await renderIcon({
            name: "location",
            filled: true,
            color: "#123456"
        });
        expect(JSON.stringify(svg)).not.toContain('"fill":"#123456"');
    });

    it("is decorative without a label and accessible with one", async () => {
        const hidden = await renderIcon({ name: "logout" });
        expect(hidden?.props).toMatchObject({
            accessible: false,
            accessibilityElementsHidden: true
        });
        const labelled = await renderIcon({
            name: "logout",
            accessibilityLabel: "Se déconnecter"
        });
        expect(labelled?.props).toMatchObject({
            accessible: true,
            accessibilityLabel: "Se déconnecter"
        });
    });

    it("uses the requested size", async () => {
        const svg = await renderIcon({ name: "profile", size: 20 });
        expect(svg?.props).toMatchObject({ width: 20, height: 20 });
    });
});
