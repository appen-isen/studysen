import { useEffect } from "react";
import { Pressable, View } from "react-native";
import { useRouter, type Href } from "expo-router";
import { BellOff, Settings } from "lucide-react-native";
import { Page, PageHeader } from "@/components/Page";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Separator } from "@/components/ui/separator";
import { Text } from "@/components/ui/text";
import { collectPresentedNotifications } from "@/hooks/useNotificationRouting";
import useNotificationsInbox, {
    type InboxItem
} from "@/stores/notificationsInboxStore";
import { getResponsiveMaxWidth } from "@/utils/responsive";

// « il y a 5 min », « hier à 18:30 », « 3 déc. à 08:00 »
function receivedLabel(date: number, now = Date.now()): string {
    const minutes = Math.floor((now - date) / 60000);
    if (minutes < 1) return "À l'instant";
    if (minutes < 60) return `Il y a ${minutes} min`;
    const day = new Date(date);
    const time = day.toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit"
    });
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const start = new Date(day);
    start.setHours(0, 0, 0, 0);
    const daysAgo = Math.round((today.getTime() - start.getTime()) / 86400000);
    if (daysAgo === 0) return `Aujourd'hui à ${time}`;
    if (daysAgo === 1) return `Hier à ${time}`;
    return `${day.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })} à ${time}`;
}

// Notifications reçues (absences, rappels, clubs...) ; un appui ouvre la page liée
export default function Inbox() {
    const router = useRouter();
    const items = useNotificationsInbox((state) => state.items);
    const clear = useNotificationsInbox((state) => state.clear);

    // Notifications arrivées pendant que l'app était fermée
    useEffect(() => {
        void collectPresentedNotifications();
    }, []);

    return (
        <Page scrollable>
            <View
                className="w-full gap-6 self-center pb-8"
                style={{ maxWidth: getResponsiveMaxWidth() }}
            >
                <PageHeader title="Notifications" returnTo="Profil">
                    <Button
                        variant="ghost"
                        size="icon"
                        onPress={() => router.push("/preferences")}
                        accessibilityLabel="Réglages des notifications"
                    >
                        <Icon
                            as={Settings}
                            className="size-5 text-foreground"
                        />
                    </Button>
                </PageHeader>

                {items.length === 0 ? (
                    <View className="items-center gap-3 py-12">
                        <Icon
                            as={BellOff}
                            className="size-8 text-muted-foreground"
                        />
                        <Text tone="muted">
                            Aucune notification pour l&apos;instant.
                        </Text>
                    </View>
                ) : (
                    <>
                        <View className="rounded-xl border border-border px-4">
                            {items.map((item, index) => (
                                <View key={item.key}>
                                    {index > 0 && <Separator />}
                                    <InboxRow
                                        item={item}
                                        onPress={
                                            item.url
                                                ? () =>
                                                      router.push(
                                                          item.url as Href
                                                      )
                                                : undefined
                                        }
                                    />
                                </View>
                            ))}
                        </View>
                        <Button
                            variant="outline"
                            className="self-center"
                            onPress={clear}
                        >
                            <Text>Effacer l&apos;historique</Text>
                        </Button>
                    </>
                )}
            </View>
        </Page>
    );
}

function InboxRow({
    item,
    onPress
}: {
    item: InboxItem;
    onPress?: () => void;
}) {
    return (
        <Pressable
            onPress={onPress}
            disabled={!onPress}
            accessibilityRole={onPress ? "button" : undefined}
            className="gap-0.5 py-3 active:opacity-70"
        >
            <View className="flex-row items-baseline justify-between gap-3">
                <Text variant="bodyMedium" className="flex-1" numberOfLines={1}>
                    {item.title}
                </Text>
                <Text variant="caption" tone="muted">
                    {receivedLabel(item.date)}
                </Text>
            </View>
            {!!item.body && (
                <Text variant="bodySmall" tone="muted" numberOfLines={3}>
                    {item.body}
                </Text>
            )}
        </Pressable>
    );
}
