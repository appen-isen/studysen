jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);

import useProfileStore, { initializeProfileStore } from "@/stores/profileStore";
import { loadStateFromStorage, saveStateToStorage } from "@/stores/storage";

describe("profileStore", () => {
    it("efface l'email personnel enregistré par une ancienne version", async () => {
        await saveStateToStorage("profile", {
            photo: "data:image/jpeg;base64,AAAA",
            email: "camille.martin@exemple.fr",
            promo: "CIR1"
        });

        await initializeProfileStore();

        expect(useProfileStore.getState()).not.toHaveProperty("email");
        expect(useProfileStore.getState().promo).toBe("CIR1");
        const stored = await loadStateFromStorage("profile");
        expect(stored).not.toHaveProperty("email");
        expect(stored).toMatchObject({ promo: "CIR1" });
    });
});
