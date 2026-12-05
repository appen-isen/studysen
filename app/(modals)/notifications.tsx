import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState, Linking, View, StyleSheet } from "react-native";
import { Button, MultiToggle } from "@/components/Buttons";
import { ColorPalette } from "@/constants/Colors";
import useColors from "@/hooks/useColors";
import { Text } from "@/components/Texts";
import {
    getNotificationPermission,
    registerDeviceForNotifications,
    requestPermissions,
    sendTestNotification,
    unregisterDeviceForNotifications
} from "@/utils/notificationConfig";
import useSettingsStore, { campusToId } from "@/stores/settingsStore";
import { refreshCourseNotifications } from "@/services/syncService";
import { Page, PageHeader } from "@/components/Page";
import { getResponsiveMaxWidth } from "@/utils/responsive";

const delays = ["Aucun", "5min", "15min", "30min", "1h"] as const;

export default function NotifSettings() {
    const { settings, setSettings } = useSettingsStore();
    const colors = useColors();
    const styles = useMemo(() => createStyles(colors), [colors]);
    const [permission, setPermission] =
        useState<Awaited<ReturnType<typeof getNotificationPermission>>>();
    const [actionFailed, setActionFailed] = useState(false);
    const permissionActionPending = useRef(false);

    const previousPermission = useRef<typeof permission>(undefined);
    const refreshPermission = useCallback(
        () =>
            getNotificationPermission()
                .then((current) => {
                    const previous = previousPermission.current;
                    previousPermission.current = current;
                    setPermission(current);
                    if (
                        previous &&
                        previous !== "granted" &&
                        current === "granted"
                    ) {
                        const { settings } = useSettingsStore.getState();
                        if (settings.clubsNotifications) {
                            void registerDeviceForNotifications(
                                campusToId(settings.campus)
                            );
                        }
                        void refreshCourseNotifications();
                    }
                })
                .catch(() => setActionFailed(true)),
        []
    );

    useEffect(() => {
        void refreshPermission();
        const subscription = AppState.addEventListener("change", (state) => {
            if (state === "active") void refreshPermission();
        });
        return () => subscription.remove();
    }, [refreshPermission]);

    const enablePermission = async () => {
        if (permissionActionPending.current) return;
        permissionActionPending.current = true;
        setActionFailed(false);
        try {
            if (permission === "blocked") {
                await Linking.openSettings();
            } else {
                await requestPermissions();
                await refreshPermission();
            }
        } catch {
            setActionFailed(true);
        } finally {
            permissionActionPending.current = false;
        }
    };

    const toggleClubsNotifications = (index: number) => {
        const enabled = index === 1;
        setSettings("clubsNotifications", enabled);
        if (!enabled) {
            void unregisterDeviceForNotifications();
        } else if (permission === "granted") {
            void registerDeviceForNotifications(campusToId(settings.campus));
        }
    };

    const handleDelayChange = (index: number) => {
        const delay = delays[index];
        if (!delay) return;
        if (delay === "Aucun") {
            setSettings("notificationsEnabled", false);
        } else {
            setSettings("notificationsDelay", delay);
            setSettings("notificationsEnabled", true);
        }
        void refreshCourseNotifications(undefined, true);
    };

    const wantsNotifications =
        settings.notificationsEnabled || settings.clubsNotifications;

    return (
        <Page style={styles.container} scrollable={true}>
            <PageHeader title="Notifications" returnTo="Profil" />
            <View style={styles.responsiveContainer}>
                {wantsNotifications && permission === "blocked" && (
                    <Text>
                        Les notifications sont bloquées dans les réglages du
                        téléphone.
                    </Text>
                )}
                {wantsNotifications && permission === "requestable" && (
                    <Text>
                        Autorisez les notifications pour recevoir vos alertes.
                    </Text>
                )}
                {permission === "unsupported" && (
                    <Text>
                        Les notifications sont indisponibles dans cette version.
                    </Text>
                )}
                {wantsNotifications &&
                    (permission === "blocked" ||
                        permission === "requestable") && (
                        <Button
                            title={
                                permission === "blocked"
                                    ? "Ouvrir Réglages"
                                    : "Autoriser"
                            }
                            textStyle={styles.buttonText}
                            onPress={enablePermission}
                        />
                    )}
                {actionFailed && (
                    <Text>
                        Vérifiez les autorisations dans les réglages du
                        téléphone.
                    </Text>
                )}
                <Text style={styles.subtitle}>RAPPELS DE COURS (BÊTA)</Text>
                <MultiToggle
                    options={[...delays]}
                    selectedIndex={
                        settings.notificationsEnabled
                            ? Math.max(
                                  0,
                                  delays.indexOf(settings.notificationsDelay)
                              )
                            : 0
                    }
                    onSelect={handleDelayChange}
                />
                <Text style={styles.subtitle}>NOTIFICATIONS DES CLUBS</Text>
                <MultiToggle
                    options={["Désactivé", "Activé"]}
                    selectedIndex={settings.clubsNotifications ? 1 : 0}
                    onSelect={toggleClubsNotifications}
                />
                {__DEV__ && permission === "granted" && wantsNotifications && (
                    <Button
                        title="Tester"
                        textStyle={styles.buttonText}
                        onPress={sendTestNotification}
                    />
                )}
            </View>
        </Page>
    );
}

const createStyles = (colors: ColorPalette) =>
    StyleSheet.create({
        container: {
            gap: 25
        },
        responsiveContainer: {
            width: "100%",
            alignSelf: "center",
            gap: 10,
            maxWidth: getResponsiveMaxWidth()
        },
        subtitle: {
            color: colors.gray,
            fontSize: 14,
            marginTop: 15,
            fontWeight: "bold"
        },
        buttonText: {
            fontSize: 16
        }
    });
