import ProfileScreen from "@/app/(tabs)/settings";
import { PageHeader } from "@/components/Page";
import { ThemeProvider } from "@/providers/ThemeProvider";
import useProfileStore from "@/stores/profileStore";
import useSettingsStore from "@/stores/settingsStore";
import { usePlanningStore } from "@/stores/webaurionStore";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("react-native-reanimated", () => ({
    __esModule: true,
    default: {
        createAnimatedComponent: (component: unknown) => component,
        View: require("react-native").View
    },
    useAnimatedStyle: () => ({}),
    withTiming: (value: unknown) => value,
    useSharedValue: (value: unknown) => ({ value }),
    useDerivedValue: (value: unknown) => ({ value })
}));
jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));
const mockRouter = {
    navigate: jest.fn(),
    push: jest.fn(),
    back: jest.fn(),
    canGoBack: jest.fn(() => false)
};
jest.mock("expo-router", () => ({ useRouter: () => mockRouter }));
jest.mock("@/stores/secureStore", () => ({
    getSecureStoreItem: jest.fn(async (key: string) =>
        key === "username" ? "p_martin" : null
    )
}));

const SAFE_AREA = {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 47, left: 0, right: 0, bottom: 34 }
};

const initialSettings = useSettingsStore.getState();
beforeEach(() => {
    useSettingsStore.setState({ ...initialSettings, isLoaded: true }, true);
    usePlanningStore.setState({ planning: [] });
    useProfileStore.setState({ photo: undefined, email: undefined, updatedAt: undefined });
    jest.clearAllMocks();
});

async function renderProfile() {
    await render(
        <SafeAreaProvider initialMetrics={SAFE_AREA}>
            <ThemeProvider>
                <ProfileScreen />
            </ThemeProvider>
        </SafeAreaProvider>
    );
}

describe("Profile page", () => {
    it("shows the student's identity and academic information only", async () => {
        await act(() => {
            useSettingsStore.getState().setSettings("username", "Camille Martin");
            usePlanningStore.setState({
                planning: [
                    {
                        id: "1",
                        title: "",
                        subject: "",
                        room: "",
                        instructors: "",
                        learners: "CIR2 Rennes 2025-2026",
                        start: "",
                        end: "",
                        className: ""
                    }
                ]
            });
        });
        await renderProfile();

        expect(screen.getByText("Camille Martin")).toBeTruthy();
        expect(await screen.findByText("@p_martin")).toBeTruthy();
        // Ligne d'informations façon X : promo, campus, année
        expect(screen.getByText("CIR2")).toBeTruthy();
        expect(screen.getByText("Campus de Rennes")).toBeTruthy();
        expect(screen.getByText("2025-2026")).toBeTruthy();
        // Chiffres (moyenne, nombre de notes)
        expect(screen.getByLabelText(/^Moyenne générale/)).toBeTruthy();
        // Sous le trait, comme un fil X vide
        expect(screen.getByText("Aucune activité récente")).toBeTruthy();
        // Couverture ISEN : pleine largeur, proportions 4:1 (s'adapte au téléphone)
        expect(screen.getByLabelText(/^ISEN Ouest : campus/)).toHaveStyle({
            width: "100%",
            aspectRatio: 4
        });

        // Plus de réglages ni d'actions de compte sur cette page (panneau latéral)
        for (const removed of ["Paramètres", "Notifications", "Signaler un problème", "Application"]) {
            expect(screen.queryByText(removed)).toBeNull();
        }
        expect(screen.queryByLabelText("Se déconnecter")).toBeNull();
        expect(screen.queryByLabelText("Choisir le thème")).toBeNull();
    });

    it("opens the grades from the figures row", async () => {
        await renderProfile();
        await fireEvent.press(screen.getByLabelText(/^Moyenne générale/));
        expect(mockRouter.navigate).toHaveBeenLastCalledWith("/notes");
    });

    it("goes back from the cover button (home when there is no history)", async () => {
        await renderProfile();
        await fireEvent.press(screen.getByLabelText("Retour"));
        expect(mockRouter.navigate).toHaveBeenLastCalledWith("/");
        mockRouter.canGoBack.mockReturnValueOnce(true);
        await fireEvent.press(screen.getByLabelText("Retour"));
        expect(mockRouter.back).toHaveBeenCalledTimes(1);
    });

    it("shows the WebAurion photo and email once synchronised", async () => {
        await renderProfile();
        expect(screen.queryByLabelText("Photo de profil")).toBeNull();

        await act(() =>
            useProfileStore.setState({
                photo: "data:image/jpeg;base64,/9j/4AAQ",
                email: "camille.martin@exemple.fr"
            })
        );
        expect(screen.getByLabelText("Photo de profil")).toBeTruthy();
        expect(screen.getByText("camille.martin@exemple.fr")).toBeTruthy();
    });

    it("hides the WebAurion photo from the switch next to the avatar", async () => {
        await act(() =>
            useProfileStore.setState({
                photo: "data:image/jpeg;base64,/9j/4AAQ"
            })
        );
        await renderProfile();
        expect(screen.getByLabelText("Photo de profil")).toBeTruthy();

        // Switch à droite de l'avatar : la photo est masquée (initiales à la place)
        await fireEvent.press(
            screen.getByLabelText("Masquer ma photo de profil")
        );
        expect(
            useSettingsStore.getState().settings.hideProfilePhoto
        ).toBe(true);
        expect(screen.queryByLabelText("Photo de profil")).toBeNull();
    });

    it("falls back to the ENT login when the name is unknown", async () => {
        await renderProfile();
        expect(await screen.findByText("p_martin")).toBeTruthy();
        expect(screen.queryByText("@p_martin")).toBeNull();
    });

    it("page headers show an icon-only back button", async () => {
        await render(
            <ThemeProvider>
                <PageHeader title="Contact" returnTo="Profil" />
            </ThemeProvider>
        );
        expect(screen.queryByText("Profil")).toBeNull();
        mockRouter.canGoBack.mockReturnValueOnce(true);
        await fireEvent.press(screen.getByLabelText("Retour vers Profil"));
        // Retour après l'animation du bouton (200 ms)
        await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    });

    it("page headers go home when there is no page to go back to", async () => {
        mockRouter.back.mockClear();
        mockRouter.navigate.mockClear();
        await render(
            <ThemeProvider>
                <PageHeader title="Contact" returnTo="Accueil" />
            </ThemeProvider>
        );
        await fireEvent.press(screen.getByLabelText("Retour vers Accueil"));
        await waitFor(() => expect(mockRouter.navigate).toHaveBeenCalledWith("/"));
        expect(mockRouter.back).not.toHaveBeenCalled();
    });
});
