import { logout } from "@/services/auth";
import { usePostsStore } from "@/stores/clubsStore";
import useProfileStore from "@/stores/profileStore";
import useSessionStore from "@/stores/sessionStore";
import { useNotesStore, usePlanningStore } from "@/stores/webaurionStore";

jest.mock("@react-native-async-storage/async-storage", () =>
    require("@react-native-async-storage/async-storage/jest/async-storage-mock")
);
// Frontières : stockage sécurisé, notifications, synchronisation, widgets
const mockRemove = jest.fn();
jest.mock("@/stores/secureStore", () => ({
    removeSecureStoreItem: (key: string) => mockRemove(key)
}));
const mockUnregister = jest.fn();
jest.mock("@/utils/notificationConfig", () => ({
    unregisterDeviceForNotifications: () => mockUnregister()
}));
const mockStopAutoSync = jest.fn();
jest.mock("@/services/syncService", () => ({
    stopAutoSync: () => mockStopAutoSync()
}));
jest.mock("@/utils/widgetSync", () => ({
    clearPlanningWidgets: jest.fn(),
    clearNotesForSiri: jest.fn(),
    syncNotesToSiri: jest.fn(),
    syncPlanningWidgets: jest.fn()
}));

it("logout clears every piece of user data (same steps as the old Profile screen)", () => {
    const logoutSso = jest.fn(async () => {});
    useSessionStore.setState({ session: { logoutSso } as never });
    usePostsStore.setState({ lastSeenPostId: 12 });
    useProfileStore.setState({ photo: "data:image/jpeg;base64,AAAA", email: "camille.martin@exemple.fr" });

    logout();

    expect(useSessionStore.getState().session).toBeNull();
    // La session SSO de l'ISEN est fermée aussi (« Se souvenir de moi »)
    expect(logoutSso).toHaveBeenCalledTimes(1);
    expect(usePlanningStore.getState().planning).toEqual([]);
    expect(useNotesStore.getState().notes).toEqual([]);
    expect(usePostsStore.getState().lastSeenPostId).toBeNull();
    // Photo et email WebAurion effacés
    expect(useProfileStore.getState().photo).toBeUndefined();
    expect(useProfileStore.getState().email).toBeUndefined();
    expect(mockRemove).toHaveBeenCalledWith("username");
    expect(mockRemove).toHaveBeenCalledWith("password");
    expect(mockUnregister).toHaveBeenCalledTimes(1);
    expect(mockStopAutoSync).toHaveBeenCalledTimes(1);
});
