jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
jest.mock("expo/fetch", () => ({ fetch: jest.fn() }));

import { updateProfileIfStale } from "@/services/syncService";
import useProfileStore from "@/stores/profileStore";
import useSessionStore from "@/stores/sessionStore";

const REGISTRATIONS = [
    { group: "A3N 2026-2027", type: "PROMOTION", code: "A3_NANTES" },
    { group: "FISA3N 2026-2027", type: "PROMOTION", code: "CIPA3_NANTES" }
];

function mockSession() {
    const session = {
        fetchPersonalInfo: jest.fn(async () => ({ gender: "male" as const })),
        fetchRegistrations: jest.fn(async () => REGISTRATIONS)
    };
    useSessionStore.setState({ session: session as never });
    return session;
}

beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date(2026, 11, 12));
});
afterEach(() => jest.useRealTimers());

it("relit les inscriptions si la liste des promos n'a jamais été lue", async () => {
    const session = mockSession();
    // Profil lu il y a 1 h par la version précédente : pas de promoChoices
    useProfileStore.setState({
        photo: "data:image/jpeg;base64,AAAA",
        promo: "A3",
        schoolYear: "2026-2027",
        registrationGroups: ["A3N 2026-2027 · PROMOTION"],
        promoChoices: undefined,
        gender: "male",
        updatedAt: Date.now() - 60 * 60 * 1000
    });

    await updateProfileIfStale();

    expect(session.fetchRegistrations).toHaveBeenCalledTimes(1);
    expect(
        useProfileStore.getState().promoChoices?.map((c) => c.promo)
    ).toEqual(["A3", "FISA3"]);
});

it("ne relit rien quand tout est à jour (moins de 24 h)", async () => {
    const session = mockSession();
    useProfileStore.setState({
        photo: "data:image/jpeg;base64,AAAA",
        promo: "A3",
        schoolYear: "2026-2027",
        registrationGroups: ["A3N 2026-2027 · PROMOTION"],
        promoChoices: [{ promo: "A3" }],
        gender: "male",
        updatedAt: Date.now() - 60 * 60 * 1000
    });

    await updateProfileIfStale();

    expect(session.fetchRegistrations).not.toHaveBeenCalled();
});
