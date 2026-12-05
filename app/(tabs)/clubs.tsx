import { useDockSpace } from "@/components/FloatingDock";
import { ChoicePopup } from "@/components/ChoicePopup";
import { ProfileMenuButton } from "@/components/ProfileMenu";
import { DotLoader } from "@/components/Sync";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Skeleton } from "@/components/ui/skeleton";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/providers/ThemeProvider";
import { useDockScroll } from "@/hooks/useDockScroll";
import useSessionStore from "@/stores/sessionStore";
import useSettingsStore, { CAMPUS, campusToId } from "@/stores/settingsStore";
import { usePostsStore } from "@/stores/clubsStore";
import { API_BASE_URL } from "@/utils/config";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { PostType } from "@/utils/types";
import { generateDemoPosts } from "@/webAurion/utils/demo";
import { fetch } from "expo/fetch";
import { useFocusEffect } from "expo-router";
import { ChevronDown, MapPin, TriangleAlert } from "lucide-react-native";
import { useCallback, useEffect, useState } from "react";
import { FlatList, Pressable, RefreshControl, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Post } from "../post-details";

const fetchLatestPost = async (
    offset: number
): Promise<{ post: PostType | null; failed: boolean }> => {
    // Pour l'utilisateur en mode démo, on renvoie un post de démo
    if (useSessionStore.getState().session?.isDemo()) {
        if (offset === 0) {
            return { post: generateDemoPosts()[0], failed: false };
        }
        return { post: null, failed: false };
    }
    try {
        //On récupère le X dernier post
        const response = await fetch(
            `${API_BASE_URL}/posts/last?offset=${offset}&campus=${campusToId(
                useSettingsStore.getState().settings.campus
            )}`
        );
        // 404 « Aucun post trouvé » : fin de la liste, pas une erreur
        if (response.status === 404) return { post: null, failed: false };
        if (!response.ok) return { post: null, failed: true };
        return { post: (await response.json()) as PostType, failed: false };
    } catch (error) {
        // Réseau indisponible ou réponse illisible : on remonte l'erreur à la page
        console.warn("Failed to fetch post", { offset, error });
        return { post: null, failed: true };
    }
};

// Post fantôme du premier chargement : même gabarit qu'un post du fil
// (avatar, en-tête, titre, lignes de texte, média 16:9)
function PostSkeleton() {
    return (
        <View className="flex-row gap-3 px-4 py-3">
            <Skeleton className="size-10 rounded-full" />
            <View className="flex-1 gap-2">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-5 w-3/4" />
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-4/5" />
                <Skeleton
                    className="w-full rounded-xl"
                    style={{ aspectRatio: 16 / 9 }}
                />
            </View>
        </View>
    );
}

export default function ClubsScreen() {
    const [posts, setPosts] = useState<PostType[]>([]);
    const [isFirstLoading, setIsFirstLoading] = useState(true);
    const [isLoading, setIsLoading] = useState(true);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [fetchError, setFetchError] = useState(false);
    const [offset, setOffset] = useState(0);
    const [hasMore, setHasMore] = useState(true);
    const [campusMenuVisible, setCampusMenuVisible] = useState(false);
    const { settings, setSettings } = useSettingsStore();
    const { markPostsAsViewed, setLastSeenPostId } = usePostsStore();
    const { colors } = useTheme();
    // Dock attaché : espace réservé et masquage au défilement
    const dockSpace = useDockSpace();
    const onDockScroll = useDockScroll();

    // Marquer les posts comme vus quand l'utilisateur ouvre cet onglet
    useFocusEffect(
        useCallback(() => {
            markPostsAsViewed();
        }, [markPostsAsViewed])
    );

    // Fonction pour rafraîchir les posts
    const onRefresh = async () => {
        setIsRefreshing(true);

        // Réinitialiser les états
        setPosts([]);
        setOffset(0);
        setHasMore(true);
        setFetchError(false);

        // Recharger les 3 premiers posts
        let localOffset = 0;
        const newPosts: PostType[] = [];

        for (let i = 0; i < 3; i++) {
            const { post, failed } = await fetchLatestPost(localOffset);
            if (post) {
                newPosts.push(post);
                localOffset += 1;
            } else {
                if (failed) setFetchError(true);
                setHasMore(failed);
                break;
            }
        }

        setPosts(newPosts);
        setOffset(localOffset);
        setIsRefreshing(false);
    };

    // Fonction pour charger un post
    const loadPosts = async () => {
        setIsLoading(true);
        setFetchError(false);
        const { post, failed } = await fetchLatestPost(offset);
        if (post) {
            setPosts((prev) => [...prev, post]);
            setOffset((prev) => prev + 1);
        } else if (failed) {
            setFetchError(true);
        } else {
            setHasMore(false);
        }
        setIsLoading(false);
    };

    // Chargement initial des 3 premiers posts
    useEffect(() => {
        const loadInitialPosts = async () => {
            let localOffset = 0;
            for (let i = 0; i < 3; i++) {
                const { post, failed } = await fetchLatestPost(localOffset);
                if (post) {
                    // On ajoute le post à la liste des posts
                    setPosts((prev) => [...prev, post]);

                    localOffset += 1;
                } else {
                    if (failed) setFetchError(true);
                    setHasMore(failed);
                    break;
                }
            }
            setOffset(localOffset);
            setIsFirstLoading(false);
            setIsLoading(false);
        };

        loadInitialPosts();
    }, []);

    return (
        <SafeAreaView className="bg-background flex-1">
            <View className="flex-1">
                {/* En-tête façon X : avatar (panneau latéral) puis titre centré */}
                <View className="h-11 flex-row items-center justify-center">
                    <View className="absolute left-4">
                        <ProfileMenuButton />
                    </View>
                    <Text variant="title">Clubs</Text>
                </View>

                {/* Ligne d'onglet comme "For you" de X : le campus filtre le fil */}
                <View className="border-border border-b px-4">
                    <Pressable
                        onPress={() => setCampusMenuVisible(true)}
                        accessibilityRole="button"
                        accessibilityLabel={`Campus : ${settings.campus}, changer de campus`}
                        className="border-primary -mb-px flex-row items-center gap-1.5 self-start border-b-2 px-1 pb-2"
                    >
                        <Icon as={MapPin} size={15} className="text-primary" />
                        <Text variant="bodyBold">{settings.campus}</Text>
                        <Icon
                            as={ChevronDown}
                            size={16}
                            className="text-primary"
                        />
                    </Pressable>
                </View>

                <FlatList
                    data={posts}
                    contentContainerStyle={{
                        maxWidth: getResponsiveMaxWidth(),
                        width: "100%",
                        alignSelf: "center",
                        // Place pour le dock
                        paddingBottom: dockSpace + 16
                    }}
                    onScroll={onDockScroll}
                    scrollEventThrottle={16}
                    keyExtractor={(_, index) => index.toString()}
                    renderItem={({ item }) => <Post post={item} />}
                    ItemSeparatorComponent={() => (
                        <View className="bg-border h-px" />
                    )}
                    refreshControl={
                        <RefreshControl
                            refreshing={isRefreshing}
                            onRefresh={onRefresh}
                            colors={[colors.primary]} // Android
                            tintColor={colors.primary} // iOS
                        />
                    }
                    onEndReached={() => {
                        // Si le chargement initial est terminé, on charge les nouveaux posts
                        // On ne charge plus si le dernier fetch n'a rien ramené
                        // Après une erreur, on attend « Réessayer » (pas de relance en boucle)
                        if (
                            !isFirstLoading &&
                            !isLoading &&
                            hasMore &&
                            !fetchError
                        ) {
                            loadPosts();
                        }
                    }}
                    onEndReachedThreshold={0.5}
                    ListEmptyComponent={
                        isFirstLoading ? (
                            <View>
                                {[0, 1, 2].map((index) => (
                                    <View key={index}>
                                        {index > 0 && (
                                            <View className="bg-border h-px" />
                                        )}
                                        <PostSkeleton />
                                    </View>
                                ))}
                            </View>
                        ) : !fetchError ? (
                            <Text tone="muted" className="mt-6 self-center">
                                Aucun post à afficher
                            </Text>
                        ) : undefined
                    }
                    ListFooterComponent={
                        fetchError ? (
                            <Alert
                                variant="destructive"
                                icon={TriangleAlert}
                                className="mx-4 mt-4"
                            >
                                <AlertTitle>
                                    Impossible de charger les posts
                                </AlertTitle>
                                <AlertDescription>
                                    Vérifiez votre connexion puis réessayez.
                                </AlertDescription>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="ml-6 mt-2 self-start"
                                    onPress={
                                        // Fil déjà affiché : on recharge seulement la suite
                                        posts.length > 0 ? loadPosts : onRefresh
                                    }
                                >
                                    <Text>Réessayer</Text>
                                </Button>
                            </Alert>
                        ) : !isFirstLoading && isLoading ? (
                            <DotLoader />
                        ) : !hasMore && posts.length > 0 ? (
                            <Text
                                variant="bodySmall"
                                tone="muted"
                                className="my-6 self-center"
                            >
                                Vous avez vu tous les posts.
                            </Text>
                        ) : undefined
                    }
                />
                {/* Choix du campus : même fenêtre floutée que le thème */}
                <ChoicePopup
                    visible={campusMenuVisible}
                    title="Campus"
                    choices={CAMPUS.map((campus) => ({
                        value: campus,
                        label: campus,
                        icon: "city" as const
                    }))}
                    value={settings.campus}
                    onSelect={(newCampus) => {
                        if (newCampus === settings.campus) return;
                        setSettings("campus", newCampus);
                        setLastSeenPostId(null);
                        // On rafraîchit les posts après le changement de campus
                        onRefresh();
                    }}
                    onClose={() => setCampusMenuVisible(false)}
                />
            </View>
        </SafeAreaView>
    );
}
