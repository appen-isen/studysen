jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo-constants", () => ({
    __esModule: true,
    default: { expoConfig: { version: "1.9.0" } }
}));
jest.mock("expo-device", () => ({
    manufacturer: "Apple",
    modelName: "iPhone 17",
    osName: "iOS",
    osVersion: "27.2"
}));
jest.mock("expo-image-picker", () => ({}));
jest.mock("react-native-reanimated", () => ({
    __esModule: true,
    default: {
        createAnimatedComponent: (component: unknown) => component,
        View: require("react-native").View
    },
    useAnimatedStyle: () => ({}),
    withTiming: (value: unknown) => value,
    withSpring: (value: unknown) => value,
    useSharedValue: (value: unknown) => ({ value }),
    useDerivedValue: (value: unknown) => ({ value }),
    useReducedMotion: () => false
}));
jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));
const mockFetch = jest.fn();
jest.mock("expo/fetch", () => ({
    fetch: (...args: unknown[]) => mockFetch(...args)
}));
jest.mock("expo-router", () => ({
    useRouter: () => ({ back: jest.fn(), navigate: jest.fn() })
}));
jest.mock("@/hooks/useStudentInfo", () => ({
    useStudentInfo: () => ({
        username: "Camille Martin",
        promo: "FISA5",
        campus: "Nantes"
    })
}));
jest.mock("@/components/Sheet", () => ({ Sheet: () => null }));
jest.mock("@/components/Modals", () => ({
    ErrorModal: () => null,
    SuccessModal: () => null
}));

import React from "react";
import {
    fireEvent,
    render,
    screen,
    waitFor
} from "@testing-library/react-native";
import Report from "@/app/(settings)/report";
import { ThemeProvider } from "@/providers/ThemeProvider";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { buildReportIssue } from "@/utils/reportIssue";
import useSettingsStore from "@/stores/settingsStore";

describe("buildReportIssue", () => {
    it("titre choisi par l'étudiant, promo et version, sans nom", () => {
        const issue = buildReportIssue({
            isSuggestion: false,
            title: "  Le planning reste vide ",
            description: "Rien ne s'affiche",
            reproductionSteps: "Ouvrir le planning",
            promo: "FISA5",
            appVersion: "1.9.0",
            device: "Apple: iPhone 17 (iOS 27.2)"
        });
        expect(issue.title).toBe("[Bug] Le planning reste vide");
        expect(issue.body).toContain("**Promo :**\nFISA5");
        expect(issue.body).toContain("**Version de Studysen :**\n1.9.0");
        expect(issue.body).toContain("**Appareil :**\nApple: iPhone 17");
        expect(issue.body).not.toMatch(/nom/i);
    });

    it("joint l'origine de la promo et les groupes d'inscription", () => {
        const issue = buildReportIssue({
            isSuggestion: false,
            title: "Mauvaise promo",
            description: "Je suis en A2",
            promo: "A2",
            promoSource: "inscriptions",
            registrationGroups: [
                "A2N 2026-2027 · PROMOTION",
                "A3N 2027-2028 · PROMOTION"
            ],
            appVersion: "1.9.0"
        });
        expect(issue.body).toContain(
            "**Promo détectée via :**\ninscriptions\n- A2N 2026-2027 · PROMOTION\n- A3N 2027-2028 · PROMOTION"
        );
    });

    it("suggestion sans promo ni appareil", () => {
        const issue = buildReportIssue({
            isSuggestion: true,
            title: "Mode hors ligne",
            description: "Ce serait pratique",
            promo: null,
            appVersion: null
        });
        expect(issue.title).toBe("[Suggestion] Mode hors ligne");
        expect(issue.body).toContain("**Promo :**\nNon renseignée");
        expect(issue.body).toContain("**Version de Studysen :**\nInconnue");
        expect(issue.body).not.toContain("Appareil");
        expect(issue.body).not.toContain("Étapes");
    });
});

describe("écran Signaler un problème", () => {
    beforeEach(() => {
        mockFetch.mockReset();
        mockFetch.mockResolvedValue({
            ok: true,
            json: async () => ({ ok: true })
        });
        useSettingsStore.setState({ isLoaded: true });
        useSettingsStore.getState().setSettings("username", "Camille Martin");
    });

    const renderReport = () =>
        render(
            <SafeAreaProvider
                initialMetrics={{
                    frame: { x: 0, y: 0, width: 390, height: 844 },
                    insets: { top: 47, left: 0, right: 0, bottom: 34 }
                }}
            >
                <ThemeProvider>
                    <Report />
                </ThemeProvider>
            </SafeAreaProvider>
        );

    it("n'envoie jamais le nom, mais la promo et la version", async () => {
        await renderReport();
        await fireEvent.changeText(
            screen.getByLabelText("Titre"),
            "Planning vide"
        );
        await fireEvent.changeText(
            screen.getByLabelText("Votre problème"),
            "Rien ne s'affiche"
        );
        await fireEvent.press(screen.getByLabelText("Envoyer le signalement"));
        await waitFor(() => expect(mockFetch).toHaveBeenCalledTimes(1));

        const payload = JSON.parse(mockFetch.mock.calls[0][1].body);
        expect(payload.title).toBe("[Bug] Planning vide");
        expect(payload.body).toContain("FISA5");
        expect(payload.body).toContain("1.9.0");
        expect(JSON.stringify(payload)).not.toContain("Camille");
        expect(JSON.stringify(payload)).not.toContain("Martin");
    });

    it("titre obligatoire : erreur sous le champ, rien n'est envoyé", async () => {
        await renderReport();
        await fireEvent.changeText(
            screen.getByLabelText("Votre problème"),
            "Rien ne s'affiche"
        );
        await fireEvent.press(screen.getByLabelText("Envoyer le signalement"));
        expect(
            await screen.findByText("Donnez un titre à votre problème.")
        ).toBeTruthy();
        expect(mockFetch).not.toHaveBeenCalled();
    });

    it("ne demande plus le nom et prénom", async () => {
        useSettingsStore.getState().setSettings("username", "");
        await renderReport();
        expect(screen.queryByPlaceholderText("Votre nom et prénom")).toBeNull();
    });
});
