jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
let mockPathname = "/";
jest.mock("expo-router", () => ({ usePathname: () => mockPathname }));
jest.mock("expo-system-ui", () => ({
    setBackgroundColorAsync: jest.fn(() => Promise.resolve())
}));

import React from "react";
import {
    fireEvent,
    render,
    renderHook,
    screen
} from "@testing-library/react-native";
import { PromoChoicePrompt } from "@/components/PromoPicker";
import { usePromoChoice, useStudentInfo } from "@/hooks/useStudentInfo";
import { ThemeProvider } from "@/providers/ThemeProvider";
import useLaunchStore from "@/stores/launchStore";
import useProfileStore from "@/stores/profileStore";
import useSettingsStore from "@/stores/settingsStore";
import { promotionChoices } from "@/utils/studentProfile";

const A3 = { promo: "A3", campus: "Nantes" as const, schoolYear: "2026-2027" };
const FISA3 = {
    promo: "FISA3",
    campus: "Nantes" as const,
    schoolYear: "2026-2027"
};

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 12));
    mockPathname = "/";
    useSettingsStore.setState({ isLoaded: true });
    useLaunchStore.setState({ done: true });
    useProfileStore.setState({
        promo: "A3",
        campus: "Nantes",
        schoolYear: "2026-2027",
        promoChoices: [A3, FISA3],
        chosenPromo: undefined
    });
});
afterEach(() => jest.useRealTimers());

describe("promotionChoices", () => {
    it("une entrée par promo de l'année en cours, sans les TD", async () => {
        expect(
            promotionChoices([
                {
                    group: "A3N 2026-2027",
                    type: "PROMOTION",
                    code: "A3_NANTES"
                },
                {
                    group: "FISA3N 2026-2027",
                    type: "PROMOTION",
                    code: "CIPA3_NANTES"
                },
                {
                    group: "FISA3N 2026-2027",
                    type: "PROMOTION",
                    code: "CIPA3_NANTES"
                },
                {
                    group: "A4N 2027-2028",
                    type: "PROMOTION",
                    code: "A4_NANTES"
                },
                { group: "TD A3N", type: "TD", code: "TD1_A3N" }
            ]).map((c) => c.promo)
        ).toEqual(["A3", "FISA3"]);
    });
});

describe("choix de la promo", () => {
    it("plusieurs promos et pas de choix : la question est à poser", async () => {
        const { result } = await renderHook(() => usePromoChoice());
        expect(result.current.shouldAsk).toBe(true);
        expect(result.current.choices).toHaveLength(2);
    });

    it("le choix de l'étudiant l'emporte sur la détection", async () => {
        useProfileStore.getState().choosePromo(FISA3);
        const { result } = await renderHook(() => useStudentInfo());
        expect(result.current.promo).toBe("FISA3");
        expect(result.current.promoSource).toBe("choix");
        expect(
            (await renderHook(() => usePromoChoice())).result.current.shouldAsk
        ).toBe(false);
    });

    it("un choix qui n'est plus proposé (nouvelle année) est ignoré", async () => {
        useProfileStore.setState({
            chosenPromo: {
                promo: "A2",
                campus: "Nantes",
                schoolYear: "2025-2026"
            }
        });
        const { result } = await renderHook(() => useStudentInfo());
        expect(result.current.promo).toBe("A3");
        expect(
            (await renderHook(() => usePromoChoice())).result.current.shouldAsk
        ).toBe(true);
    });

    it("une seule promo : aucune question", async () => {
        useProfileStore.setState({ promoChoices: [A3] });
        const { result } = await renderHook(() => usePromoChoice());
        expect(result.current.shouldAsk).toBe(false);
        expect(result.current.choices).toEqual([]);
    });
});

describe("question au lancement", () => {
    const renderPrompt = () =>
        render(
            <ThemeProvider>
                <PromoChoicePrompt />
            </ThemeProvider>
        );

    it("propose les promos et enregistre le choix", async () => {
        await renderPrompt();
        expect(screen.getByText("Choisissez votre promo")).toBeTruthy();
        await fireEvent.press(screen.getByText("FISA3"));
        expect(useProfileStore.getState().chosenPromo?.promo).toBe("FISA3");
    });

    it("obligatoire : aucune promo présélectionnée, impossible de fermer", async () => {
        await renderPrompt();
        expect(screen.getByText("Choisissez votre promo")).toBeTruthy();
        // Pas de fond « Fermer » : la fenêtre reste ouverte
        expect(screen.queryByLabelText("Fermer")).toBeNull();
        expect(
            screen
                .getAllByRole("radio")
                .every((radio) => !radio.props.accessibilityState?.checked)
        ).toBe(true);
        expect(useProfileStore.getState().chosenPromo).toBeUndefined();
    });

    it("reste posée tant qu'aucun choix n'est fait", async () => {
        await renderPrompt();
        expect(screen.getByText("Choisissez votre promo")).toBeTruthy();
        await fireEvent.press(screen.getByText("A3"));
        expect(useProfileStore.getState().chosenPromo?.promo).toBe("A3");
        const { result } = await renderHook(() => usePromoChoice());
        expect(result.current.shouldAsk).toBe(false);
    });

    it("jamais par-dessus la fiche Nouveautés ni l'écran de lancement", async () => {
        mockPathname = "/whats-new";
        await renderPrompt();
        expect(screen.queryByText("Choisissez votre promo")).toBeNull();
        mockPathname = "/";
        useLaunchStore.setState({ done: false });
        await renderPrompt();
        expect(screen.queryByText("Choisissez votre promo")).toBeNull();
    });
});
