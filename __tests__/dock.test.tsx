import {
    DOCK_SCROLL_THRESHOLD,
    dockVisibilityFor
} from "@/hooks/useDockScroll";
import {
    DOCK_HEIGHT,
    dockSpaceFor,
    FloatingDock
} from "@/components/FloatingDock";
import {
    drawerProgressFor,
    isDrawerSwipe,
    ProfileMenuButton,
    shouldDrawerOpen,
    SideDrawerProvider,
    UserAvatar
} from "@/components/ProfileMenu";
import { ThemeProvider } from "@/providers/ThemeProvider";
import useDockStore from "@/stores/dockStore";
import useSettingsStore from "@/stores/settingsStore";
import { usePlanningStore } from "@/stores/webaurionStore";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor
} from "@testing-library/react-native";
import { Text } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

// Mesures d'un iPhone (Expo Router fournit ce provider dans l'app)
const SAFE_AREA = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 }
};

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));
const mockRouter = { navigate: jest.fn(), push: jest.fn(), replace: jest.fn() };
const mockLogout = jest.fn();
jest.mock("@/services/auth", () => ({ logout: () => mockLogout() }));
// Identifiant ENT enregistré à la connexion (stockage sécurisé)
let mockLoginId: string | null = null;
jest.mock("@/stores/secureStore", () => ({
    getSecureStoreItem: jest.fn(async (key: string) =>
        key === "username" ? mockLoginId : null
    )
}));
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));

const metrics = (y: number, content = 2000, viewport = 800) => ({
    contentOffset: { x: 0, y },
    contentSize: { width: 400, height: content },
    layoutMeasurement: { width: 400, height: viewport }
});

const initialSettings = useSettingsStore.getState();
beforeEach(() => {
    mockLoginId = null;
    useSettingsStore.setState({ ...initialSettings, isLoaded: true }, true);
    useDockStore.setState({ visible: true });
    jest.clearAllMocks();
});

describe("dock visibility rule", () => {
    it("hides when the content scrolls down (finger up)", () => {
        expect(
            dockVisibilityFor(100, metrics(100 + DOCK_SCROLL_THRESHOLD + 1))
        ).toBe(false);
    });

    it("shows again when the content scrolls back up", () => {
        expect(
            dockVisibilityFor(400, metrics(400 - DOCK_SCROLL_THRESHOLD - 1))
        ).toBe(true);
    });

    it("ignores small movements to avoid flicker", () => {
        expect(
            dockVisibilityFor(100, metrics(100 + DOCK_SCROLL_THRESHOLD))
        ).toBeNull();
        expect(
            dockVisibilityFor(100, metrics(100 - DOCK_SCROLL_THRESHOLD))
        ).toBeNull();
    });

    it("is always visible at the top (and during pull-to-refresh)", () => {
        expect(dockVisibilityFor(50, metrics(0))).toBe(true);
        expect(dockVisibilityFor(0, metrics(-40))).toBe(true);
    });

    it("is visible at the end of the list", () => {
        expect(dockVisibilityFor(1100, metrics(1200))).toBe(true);
    });
});

function dockProps(index = 0) {
    const routes = [
        { key: "home-1", name: "index" },
        { key: "clubs-1", name: "clubs" },
        { key: "notes-1", name: "notes" }
    ];
    const descriptors = {
        "home-1": {
            options: {
                title: "Accueil",
                tabBarIcon: () => <Text>icon-home</Text>
            }
        },
        "clubs-1": {
            options: {
                title: "Clubs",
                tabBarIcon: () => <Text>icon-clubs</Text>
            }
        },
        "notes-1": { options: { title: "Notes", hidden: true } }
    };
    return {
        state: { index, routes },
        descriptors,
        emitter: { emit: jest.fn(() => ({ defaultPrevented: false })) },
        navigateToTab: jest.fn(),
        insets: { top: 0, right: 0, bottom: 34, left: 0 }
    } as unknown as React.ComponentProps<typeof FloatingDock>;
}

async function renderDock(props = dockProps()) {
    await render(
        <ThemeProvider>
            <FloatingDock {...props} />
        </ThemeProvider>
    );
    return props;
}

describe("FloatingDock", () => {
    it("shows visible tabs only (hidden Notes tab is skipped)", async () => {
        await renderDock();
        expect(screen.getByLabelText("Accueil")).toBeTruthy();
        expect(screen.getByLabelText("Clubs")).toBeTruthy();
        expect(screen.queryByLabelText("Notes")).toBeNull();
        expect(
            screen.getByLabelText("Accueil").props.accessibilityState
        ).toMatchObject({ selected: true });
        // Icônes seules : aucun libellé visible, le nom reste lu par l'accessibilité
        expect(screen.queryByText("Accueil")).toBeNull();
        expect(screen.queryByText("Clubs")).toBeNull();
    });

    it("navigates like the default tab bar", async () => {
        const props = await renderDock();
        await fireEvent.press(screen.getByLabelText("Clubs"));
        expect(props.emitter.emit).toHaveBeenCalledWith(
            expect.objectContaining({ type: "tabPress", target: "clubs-1" })
        );
        expect(props.navigateToTab).toHaveBeenCalledWith("clubs-1");
    });

    it("does not navigate when pressing the current tab", async () => {
        const props = await renderDock();
        await fireEvent.press(screen.getByLabelText("Accueil"));
        expect(props.navigateToTab).not.toHaveBeenCalled();
    });

    it("is attached to the bottom edge, full width, above the home indicator", async () => {
        await renderDock();
        const dock = screen.getByTestId("dock");
        const style = Object.assign(
            {},
            ...[dock.props.style].flat(Infinity).filter(Boolean)
        );
        expect(style).toMatchObject({
            height: DOCK_HEIGHT + 34,
            paddingBottom: 34
        });
        expect(style.borderRadius).toBeUndefined();
        expect(dockSpaceFor(34)).toBe(DOCK_HEIGHT + 34);
        expect(dockSpaceFor(0)).toBe(DOCK_HEIGHT);
    });

    it("shows the dock again when the tab changes", async () => {
        await act(() => useDockStore.getState().hide());
        await renderDock(dockProps(1));
        expect(useDockStore.getState().visible).toBe(true);
    });
});

describe("profile menu", () => {
    it("shows promo and campus read from the planning (school year stays on the profile page)", async () => {
        await act(() =>
            usePlanningStore.setState({
                planning: [
                    {
                        id: "1",
                        title: "",
                        subject: "",
                        room: "",
                        instructors: "",
                        learners: "CIR1 Brest 2024-2025",
                        start: "",
                        end: "",
                        className: ""
                    }
                ]
            })
        );
        await render(
            <SafeAreaProvider initialMetrics={SAFE_AREA}>
                <ThemeProvider>
                    <SideDrawerProvider>
                        <ProfileMenuButton />
                    </SideDrawerProvider>
                </ThemeProvider>
            </SafeAreaProvider>
        );
        await fireEvent.press(
            screen.getByLabelText("Ouvrir le menu du profil")
        );
        expect(screen.getByText("CIR1")).toBeTruthy();
        expect(screen.getByText("Brest")).toBeTruthy();
        expect(screen.queryByText("2024-2025")).toBeNull();
        await act(() => usePlanningStore.setState({ planning: [] }));
    });

    it("falls back to the ENT login when the name is unknown, else shows it as @handle", async () => {
        mockLoginId = "p_martin";
        const view = await render(
            <SafeAreaProvider initialMetrics={SAFE_AREA}>
                <ThemeProvider>
                    <SideDrawerProvider>
                        <ProfileMenuButton />
                    </SideDrawerProvider>
                </ThemeProvider>
            </SafeAreaProvider>
        );
        // Nom vide (ancienne connexion cassée) : l'identifiant ENT le remplace
        expect(
            await screen.findByText("p_martin", { includeHiddenElements: true })
        ).toBeTruthy();

        await act(() =>
            useSettingsStore
                .getState()
                .setSettings("username", "Camille Martin")
        );
        expect(
            screen.getByText("Camille Martin", { includeHiddenElements: true })
        ).toBeTruthy();
        expect(
            screen.getByText("@p_martin", { includeHiddenElements: true })
        ).toBeTruthy();
        await view.unmount();
    });

    it("offers the theme picker at the top and logout at the bottom of the panel", async () => {
        await render(
            <SafeAreaProvider initialMetrics={SAFE_AREA}>
                <ThemeProvider>
                    <SideDrawerProvider>
                        <ProfileMenuButton />
                    </SideDrawerProvider>
                </ThemeProvider>
            </SafeAreaProvider>
        );
        await fireEvent.press(
            screen.getByLabelText("Ouvrir le menu du profil")
        );

        // Thème : un bouton à droite de l'avatar ouvre le choix parmi les trois
        await fireEvent.press(
            screen.getByLabelText("Changer de thème", { exact: false })
        );
        await fireEvent.press(screen.getByText("Sombre"));
        expect(useSettingsStore.getState().settings.theme).toBe("dark");
        await fireEvent.press(
            screen.getByLabelText("Changer de thème", { exact: false })
        );
        await fireEvent.press(screen.getByText("Automatique"));
        expect(useSettingsStore.getState().settings.theme).toBe("system");

        // Déconnexion : confirmation, puis retour à la connexion
        await fireEvent.press(
            screen.getByLabelText("Ouvrir le menu du profil", {
                includeHiddenElements: true
            })
        );
        await fireEvent.press(screen.getByLabelText("Déconnexion"));
        expect(mockLogout).not.toHaveBeenCalled();
        // La confirmation apparaît après la fermeture du panneau
        await fireEvent.press(await screen.findByText("Confirmer"));
        expect(mockLogout).toHaveBeenCalledTimes(1);
        expect(mockRouter.replace).toHaveBeenCalledWith("/login");
    });

    it("shows a default silhouette instead of initials without a photo", async () => {
        await act(() =>
            useSettingsStore
                .getState()
                .setSettings("username", "Camille Martin")
        );
        await render(
            <ThemeProvider>
                <UserAvatar />
            </ThemeProvider>
        );
        expect(screen.getByLabelText("Avatar par défaut")).toBeTruthy();
        expect(screen.queryByText("CM")).toBeNull();
    });

    it("opens the side panel and navigates to tabs and stacked screens", async () => {
        await act(() =>
            useSettingsStore
                .getState()
                .setSettings("username", "Camille Martin")
        );
        // Profil hors du dock : il est proposé dans le panneau
        await act(() =>
            useSettingsStore.getState().setSettings("profileInDock", false)
        );
        await render(
            <SafeAreaProvider initialMetrics={SAFE_AREA}>
                <ThemeProvider>
                    <SideDrawerProvider>
                        <ProfileMenuButton />
                    </SideDrawerProvider>
                </ThemeProvider>
            </SafeAreaProvider>
        );
        // Fermé : le panneau est ignoré par les lecteurs d'écran
        expect(
            screen.getByText("Camille Martin", { includeHiddenElements: true })
        ).toBeTruthy();
        expect(screen.queryByText("Camille Martin")).toBeNull();

        await fireEvent.press(
            screen.getByLabelText("Ouvrir le menu du profil")
        );
        // Ouvert : panneau accessible, page masquée, bout de page cliquable pour fermer
        expect(screen.getByText("Camille Martin")).toBeTruthy();
        expect(screen.queryByLabelText("Ouvrir le menu du profil")).toBeNull();
        // Sans planning ni notes : campus du réglage, pas de promo
        expect(screen.getByText("Nantes")).toBeTruthy();
        expect(screen.queryByText("Promo", { exact: false })).toBeNull();
        // Sections X : principales en haut, secondaires (dont "À propos") en bas
        expect(screen.getByText("Profil")).toBeTruthy();
        expect(screen.getByText("À propos")).toBeTruthy();
        expect(screen.queryByText("Application")).toBeNull();

        await fireEvent.press(screen.getByText("Mes notes"));
        // La navigation attend la fermeture du panneau
        await waitFor(() =>
            expect(mockRouter.navigate).toHaveBeenCalledWith("/notes")
        );

        await fireEvent.press(
            screen.getByLabelText("Ouvrir le menu du profil", {
                includeHiddenElements: true
            })
        );
        await fireEvent.press(screen.getByText("Réglages"));
        await waitFor(() =>
            expect(mockRouter.push).toHaveBeenCalledWith("/preferences")
        );
        // La cloche mène aux notifications reçues
        await fireEvent.press(
            screen.getByLabelText("Ouvrir le menu du profil", {
                includeHiddenElements: true
            })
        );
        await fireEvent.press(screen.getByLabelText("Notifications reçues"));
        await waitFor(() =>
            expect(mockRouter.push).toHaveBeenCalledWith("/inbox")
        );
    });
});

describe("profile entry", () => {
    it("is left out of the side panel when the Profil tab is in the dock (default)", async () => {
        expect(useSettingsStore.getState().settings.profileInDock).toBe(true);
        await render(
            <SafeAreaProvider initialMetrics={SAFE_AREA}>
                <ThemeProvider>
                    <SideDrawerProvider>
                        <ProfileMenuButton />
                    </SideDrawerProvider>
                </ThemeProvider>
            </SafeAreaProvider>
        );
        await fireEvent.press(
            screen.getByLabelText("Ouvrir le menu du profil")
        );
        expect(screen.getByText("Mes notes")).toBeTruthy();
        expect(screen.queryByText("Profil")).toBeNull();
    });
});

describe("side drawer swipe", () => {
    const width = 300;

    it("opens with a horizontal swipe to the right, closes with one to the left", () => {
        expect(isDrawerSwipe(false, { dx: 20, dy: 2 })).toBe(true);
        expect(isDrawerSwipe(false, { dx: -20, dy: 2 })).toBe(false);
        expect(isDrawerSwipe(true, { dx: -20, dy: 2 })).toBe(true);
        expect(isDrawerSwipe(true, { dx: 20, dy: 2 })).toBe(false);
    });

    it("leaves vertical scrolling and taps to the page", () => {
        expect(isDrawerSwipe(false, { dx: 20, dy: 15 })).toBe(false);
        expect(isDrawerSwipe(false, { dx: 5, dy: 0 })).toBe(false);
    });

    it("follows the finger, clamped between closed and open", () => {
        expect(drawerProgressFor(false, 150, width)).toBe(0.5);
        expect(drawerProgressFor(false, 500, width)).toBe(1);
        expect(drawerProgressFor(true, -150, width)).toBe(0.5);
        expect(drawerProgressFor(true, -500, width)).toBe(0);
    });

    it("settles on distance or speed, otherwise springs back", () => {
        expect(shouldDrawerOpen(false, { dx: 120, dy: 0 }, width)).toBe(true);
        expect(shouldDrawerOpen(false, { dx: 40, dy: 0 }, width)).toBe(false);
        expect(shouldDrawerOpen(false, { dx: 40, dy: 0, vx: 0.8 }, width)).toBe(
            true
        );
        expect(shouldDrawerOpen(true, { dx: -120, dy: 0 }, width)).toBe(false);
        expect(shouldDrawerOpen(true, { dx: -40, dy: 0 }, width)).toBe(true);
        expect(
            shouldDrawerOpen(true, { dx: -40, dy: 0, vx: -0.8 }, width)
        ).toBe(false);
    });
});
