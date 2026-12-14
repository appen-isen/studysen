import ProfileScreen from "@/app/(tabs)/settings";
import { PageHeader } from "@/components/Page";
import { ThemeProvider } from "@/providers/ThemeProvider";
import useProfileStore from "@/stores/profileStore";
import useAbsencesStore from "@/stores/absencesStore";
import useSettingsStore from "@/stores/settingsStore";
import type { Absence } from "@/webAurion/utils/AbsenceUtils";
import { usePlanningStore } from "@/stores/webaurionStore";
import {
    act,
    fireEvent,
    render,
    screen,
    waitFor
} from "@testing-library/react-native";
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
const mockLogout = jest.fn();
jest.mock("@/services/auth", () => ({ logout: () => mockLogout() }));
const mockRouter = {
    navigate: jest.fn(),
    push: jest.fn(),
    replace: jest.fn(),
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
    useAbsencesStore.setState({ report: null, submittedIds: [] });
    useProfileStore.setState({ photo: undefined, updatedAt: undefined });
    jest.clearAllMocks();
});

const absence = (id: string, kind: Absence["kind"]): Absence => ({
    id,
    date: "2026-12-03",
    dateLabel: "03/12/2026",
    start: "08:00",
    end: "10:00",
    duration: "2:00",
    reason: "",
    kind,
    course: "",
    instructor: "",
    discipline: ""
});

function setReport(absences: Absence[], totalDuration = "") {
    useAbsencesStore.setState({
        report: { absences, total: absences.length, totalDuration }
    });
}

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
            useSettingsStore
                .getState()
                .setSettings("username", "Camille Martin");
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
        // Couverture ISEN : pleine largeur, proportions 4:1 (s'adapte au téléphone)
        expect(screen.getByLabelText(/^ISEN Ouest : campus/)).toHaveStyle({
            width: "100%",
            aspectRatio: 4
        });

        // Plus de réglages ni d'actions de compte sur cette page (panneau latéral)
        for (const removed of [
            "Paramètres",
            "Notifications",
            "Signaler un problème",
            "Application"
        ]) {
            expect(screen.queryByText(removed)).toBeNull();
        }
        expect(screen.queryByLabelText("Se déconnecter")).toBeNull();
        expect(screen.queryByLabelText("Choisir le thème")).toBeNull();
    });

    it("opens the grades from the grades card", async () => {
        await renderProfile();
        await fireEvent.press(screen.getByLabelText(/^Mes notes/));
        expect(mockRouter.navigate).toHaveBeenLastCalledWith("/notes");
    });

    it("shows the absences waiting for a justification, not the submitted ones", async () => {
        setReport(
            [
                absence("1", "unjustified"),
                absence("2", "late"),
                absence("3", "unjustified"),
                absence("4", "justified")
            ],
            "6:00"
        );
        useAbsencesStore.setState({ submittedIds: ["3"] });
        await renderProfile();

        const card = screen.getByLabelText(/^Absences/);
        expect(card.props.accessibilityLabel).toBe(
            "Absences 2, À justifier · 6:00 au total"
        );
        await fireEvent.press(card);
        expect(mockRouter.push).toHaveBeenLastCalledWith("/absences");
    });

    it("says nothing is left to justify", async () => {
        setReport([absence("1", "justified")]);
        await renderProfile();
        expect(
            screen.getByLabelText(/^Absences/).props.accessibilityLabel
        ).toBe("Absences 0, Rien à justifier");
    });

    it("says absences are not synchronised yet", async () => {
        await renderProfile();
        expect(
            screen.getByLabelText(/^Absences/).props.accessibilityLabel
        ).toBe("Absences –, Pas encore synchronisées");
    });

    it("opens the free rooms from its card", async () => {
        await renderProfile();
        await fireEvent.press(screen.getByLabelText(/^Salles libres/));
        expect(mockRouter.push).toHaveBeenLastCalledWith("/free-rooms");
    });

    it("opens the settings", async () => {
        await renderProfile();
        await fireEvent.press(screen.getByLabelText("Réglages"));
        expect(mockRouter.push).toHaveBeenLastCalledWith("/preferences");
    });

    it("logs out only after confirmation", async () => {
        await renderProfile();
        await fireEvent.press(screen.getByLabelText("Déconnexion"));
        expect(mockLogout).not.toHaveBeenCalled();

        await fireEvent.press(await screen.findByText("Confirmer"));
        expect(mockLogout).toHaveBeenCalledTimes(1);
        expect(mockRouter.replace).toHaveBeenCalledWith("/login");
    });

    it("keeps the session when the logout is cancelled", async () => {
        await renderProfile();
        await fireEvent.press(screen.getByLabelText("Déconnexion"));
        await fireEvent.press(await screen.findByText("Annuler"));
        expect(mockLogout).not.toHaveBeenCalled();
        expect(mockRouter.replace).not.toHaveBeenCalled();
    });

    it("goes back from the cover button (home when there is no history)", async () => {
        await renderProfile();
        await fireEvent.press(screen.getByLabelText("Retour"));
        expect(mockRouter.navigate).toHaveBeenLastCalledWith("/");
        mockRouter.canGoBack.mockReturnValueOnce(true);
        await fireEvent.press(screen.getByLabelText("Retour"));
        expect(mockRouter.back).toHaveBeenCalledTimes(1);
    });

    it("shows the WebAurion photo once synchronised, never an email", async () => {
        await renderProfile();
        expect(screen.queryByLabelText("Photo de profil")).toBeNull();

        await act(() =>
            useProfileStore.setState({
                photo: "data:image/jpeg;base64,/9j/4AAQ"
            })
        );
        expect(screen.getByLabelText("Photo de profil")).toBeTruthy();
        expect(screen.queryByText(/@/)).toBeNull();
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
        expect(useSettingsStore.getState().settings.hideProfilePhoto).toBe(
            true
        );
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
        await waitFor(() =>
            expect(mockRouter.navigate).toHaveBeenCalledWith("/")
        );
        expect(mockRouter.back).not.toHaveBeenCalled();
    });
});
