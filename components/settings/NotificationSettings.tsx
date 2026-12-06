import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, View } from "react-native";
import { Bell, BellOff } from "lucide-react-native";
import { ChoicePopup, type Choice } from "@/components/ChoicePopup";
import {
    SettingsSection,
    SwitchRow,
    ValueRow
} from "@/components/settings/SettingRows";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import {
    refreshAbsenceReminders,
    refreshCourseNotifications
} from "@/services/syncService";
import useSettingsStore, {
    campusToId,
    type NotificationDelay
} from "@/stores/settingsStore";
import {
    getNotificationPermission,
    registerDeviceForNotifications,
    requestPermissions,
    sendTestNotification,
    syncSeasonalGreetings,
    unregisterDeviceForNotifications
} from "@/utils/notificationConfig";
import { isFestiveSeason } from "@/utils/season";

type DelayChoice = NotificationDelay | "off";

const DELAY_CHOICES: Choice<DelayChoice>[] = [
    { value: "off", label: "Aucun" },
    { value: "5min", label: "5 min avant" },
    { value: "15min", label: "15 min avant" },
    { value: "30min", label: "30 min avant" },
    { value: "1h", label: "1 h avant" }
];

type Permission = Awaited<ReturnType<typeof getNotificationPermission>>;

// Paramètres des notifications (page Réglages) : rappels de cours, clubs, absences
export function NotificationSettings() {
    const { settings, setSettings } = useSettingsStore();
    const [permission, setPermission] = useState<Permission>();
    const [actionFailed, setActionFailed] = useState(false);
    const [delayOpen, setDelayOpen] = useState(false);
    const permissionActionPending = useRef(false);

    const previousPermission = useRef<Permission | undefined>(undefined);
    const refreshPermission = useCallback(
        () =>
            getNotificationPermission()
                .then((current) => {
                    const previous = previousPermission.current;
                    previousPermission.current = current;
                    setPermission(current);
                    // Autorisation accordée à l'instant : on programme ce qui attendait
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
                        void refreshAbsenceReminders();
                        void syncSeasonalGreetings();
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

    const toggleClubs = (enabled: boolean) => {
        setSettings("clubsNotifications", enabled);
        if (!enabled) {
            void unregisterDeviceForNotifications();
        } else if (permission === "granted") {
            void registerDeviceForNotifications(campusToId(settings.campus));
        }
    };

    const changeDelay = (choice: DelayChoice) => {
        if (choice === "off") {
            setSettings("notificationsEnabled", false);
        } else {
            setSettings("notificationsDelay", choice);
            setSettings("notificationsEnabled", true);
        }
        void refreshCourseNotifications(undefined, true);
    };

    const toggleReminders = (enabled: boolean) => {
        setSettings("absenceReminders", enabled);
        void refreshAbsenceReminders();
    };

    const toggleGreetings = (enabled: boolean) => {
        setSettings("seasonalGreetings", enabled);
        void syncSeasonalGreetings();
    };

    // Les vœux ne comptent que pendant les fêtes, quand leur réglage est visible
    const festiveSeason = isFestiveSeason();
    const anyEnabled =
        settings.notificationsEnabled ||
        settings.clubsNotifications ||
        settings.absenceNotifications ||
        settings.noteNotifications ||
        settings.planningNotifications ||
        settings.absenceReminders ||
        (festiveSeason && settings.seasonalGreetings);

    // Bouton du titre : tout couper si au moins une notification est active, sinon tout activer
    const toggleAll = () => {
        const enabled = !anyEnabled;
        setSettings("notificationsEnabled", enabled);
        setSettings("absenceNotifications", enabled);
        setSettings("noteNotifications", enabled);
        setSettings("planningNotifications", enabled);
        toggleClubs(enabled);
        toggleReminders(enabled);
        toggleGreetings(enabled);
        void refreshCourseNotifications(undefined, true);
        if (enabled && permission === "requestable") void enablePermission();
    };

    const delay: DelayChoice = settings.notificationsEnabled
        ? settings.notificationsDelay
        : "off";
    const delayLabel =
        DELAY_CHOICES.find((choice) => choice.value === delay)?.label ?? "";
    const needsPermission =
        anyEnabled &&
        (permission === "blocked" || permission === "requestable");

    return (
        <SettingsSection
            title="Notifications"
            action={
                <Button
                    variant="ghost"
                    size="icon"
                    onPress={toggleAll}
                    accessibilityLabel={
                        anyEnabled
                            ? "Désactiver toutes les notifications"
                            : "Activer toutes les notifications"
                    }
                >
                    <Icon
                        as={anyEnabled ? BellOff : Bell}
                        className="size-6 text-foreground"
                    />
                </Button>
            }
        >
            {(needsPermission || actionFailed) && (
                <View className="gap-3 py-3">
                    {actionFailed ? (
                        <Text tone="muted">
                            Vérifiez les autorisations dans les réglages du
                            téléphone.
                        </Text>
                    ) : (
                        <Text tone="muted">
                            {permission === "blocked"
                                ? "Notifications bloquées dans les réglages du téléphone."
                                : "Autorisez les notifications pour recevoir vos alertes."}
                        </Text>
                    )}
                    {needsPermission && (
                        <Button
                            variant="outline"
                            className="self-start"
                            onPress={enablePermission}
                        >
                            <Text>
                                {permission === "blocked"
                                    ? "Ouvrir les réglages"
                                    : "Autoriser"}
                            </Text>
                        </Button>
                    )}
                </View>
            )}
            <ValueRow
                label="Rappels de cours"
                value={delayLabel}
                onPress={() => setDelayOpen(true)}
            />
            <Separator />
            <SwitchRow
                label="Clubs"
                checked={settings.clubsNotifications}
                onChange={toggleClubs}
            />
            <Separator />
            <SwitchRow
                label="Changements de planning"
                description="Cours déplacé, changement de salle, cours ajouté ou retiré."
                checked={settings.planningNotifications}
                onChange={(enabled) =>
                    setSettings("planningNotifications", enabled)
                }
            />
            <Separator />
            <SwitchRow
                label="Nouvelles notes"
                checked={settings.noteNotifications}
                onChange={(enabled) =>
                    setSettings("noteNotifications", enabled)
                }
            />
            <Separator />
            <SwitchRow
                label="Nouvelles absences"
                checked={settings.absenceNotifications}
                onChange={(enabled) =>
                    setSettings("absenceNotifications", enabled)
                }
            />
            <Separator />
            <SwitchRow
                label="Rappels de justification"
                description="48 h et 12 h avant la fin du délai de 72 h."
                checked={settings.absenceReminders}
                onChange={toggleReminders}
            />
            {/* Réglage visible seulement pendant les fêtes (1er déc. → 6 janv.) */}
            {festiveSeason && (
                <>
                    <Separator />
                    <SwitchRow
                        label="Vœux de fin d'année"
                        description="Joyeux Noël le 25 décembre, bonne année le 1er janvier."
                        checked={settings.seasonalGreetings}
                        onChange={toggleGreetings}
                    />
                </>
            )}
            {__DEV__ && permission === "granted" && anyEnabled && (
                <Button
                    variant="outline"
                    className="mb-3 self-start"
                    onPress={sendTestNotification}
                >
                    <Text>Tester</Text>
                </Button>
            )}
            <ChoicePopup
                visible={delayOpen}
                title="Rappels de cours"
                choices={DELAY_CHOICES}
                value={delay}
                onSelect={changeDelay}
                onClose={() => setDelayOpen(false)}
            />
        </SettingsSection>
    );
}
