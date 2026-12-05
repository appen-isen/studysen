import { Page, PageHeader } from "@/components/Page";
import { AspectRatio } from "@/components/ui/aspect-ratio";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import { usePostDetailsStore } from "@/stores/clubsStore";
import { getFirstLetters } from "@/utils/account";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { postImageRatio } from "@/utils/postImage";
import { PostType } from "@/utils/types";
import { Href, useRouter } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import {
    Cake,
    Clock,
    ExternalLink,
    MapPin,
    Share as ShareIcon,
    Ticket,
    type LucideIcon
} from "lucide-react-native";
import { useState } from "react";
import { Modal, Pressable, Share, View } from "react-native";
import { Image as ExpoImage } from "expo-image";

export default function PostDetailsScreen() {
    const { currentPost } = usePostDetailsStore();
    if (currentPost === null) {
        return (
            <Page>
                <PageHeader title="Post" returnTo="Clubs"></PageHeader>
                <Text style={{ textAlign: "center", marginTop: 20 }}>
                    Le post que vous cherchez n&apos;existe pas.
                </Text>
            </Page>
        );
    }
    return (
        <Page scrollable>
            <PageHeader
                title={currentPost.type === "event" ? "Événement" : "Post"}
                returnTo="Clubs"
            ></PageHeader>
            <View
                className="w-full self-center"
                style={{ maxWidth: getResponsiveMaxWidth() }}
            >
                <Post post={currentPost} details={true}></Post>
            </View>
        </Page>
    );
}

// Ratios déjà connus (par adresse) : en revenant sur un post, le cadre a
// d'emblée la bonne forme, sans saut
const knownRatios = new Map<string, number>();

// Bornes du cadre : une affiche très haute ou une bannière très large est
// recadrée (centrée) au lieu d'envahir l'écran ou de devenir une bande fine.
// Fil : de 4:5 à 2:1, comme X. Détail : jusqu'à 9:16 pour voir l'affiche entière.

// Image du post : le cadre prend le ratio réel de l'image (donné par le
// chargement lui-même, sans second téléchargement), borné selon le contexte
function PostImage({ uri, details }: { uri: string; details?: boolean }) {
    const [ratio, setRatio] = useState(() => knownRatios.get(uri));
    const shown = postImageRatio(ratio, details);

    return (
        <AspectRatio
            ratio={shown}
            className="border-border bg-muted mt-1 overflow-hidden rounded-xl border"
        >
            <ExpoImage
                source={{ uri }}
                style={{ width: "100%", height: "100%" }}
                contentFit="cover"
                transition={150}
                cachePolicy="memory-disk"
                accessibilityIgnoresInvertColors
                onLoad={({ source }) => {
                    if (source.width > 0 && source.height > 0) {
                        const real = source.width / source.height;
                        knownRatios.set(uri, real);
                        setRatio(real);
                    }
                }}
            />
        </AspectRatio>
    );
}

// Pastille d'information : icône + texte dans un contour (adresse, horaire, prix, âge)
function MetaChip({ icon, label }: { icon: LucideIcon; label: string }) {
    return (
        <Badge variant="outline" className="gap-1.5 px-2.5 py-1">
            <Icon as={icon} size={13} className="text-muted-foreground" />
            <Text>{label}</Text>
        </Badge>
    );
}

// Post de club affiché comme un tweet : avatar du club, nom, date, contenu,
// média en 16:9, infos pratiques, puis la ligne d'actions de X (lien, partage)
export function Post(props: { post: PostType; details?: boolean }) {
    const {
        type,
        date,
        title,
        club,
        description,
        address,
        info,
        imageUri,
        link
    } = props.post;

    const router = useRouter();
    const { setCurrentPost } = usePostDetailsStore();
    const [imageViewerVisible, setImageViewerVisible] = useState(false);

    const openDetails = () => {
        setCurrentPost(props.post);
        router.push("/post-details");
    };
    const openLink = () => {
        if (!link) return;
        // Les liens de l'API sont externes : navigateur intégré comme sur X.
        // Un chemin relatif reste une route interne.
        if (link.startsWith("/")) router.push(link as Href);
        else WebBrowser.openBrowserAsync(link);
    };
    const sharePost = () =>
        Share.share({
            message: `${title} — ${club.name}${link ? `\n${link}` : ""}`
        }).catch(() => {});

    // Domaine affiché sur la carte du lien ("From youtube.com" comme sur X)
    const linkDomain = link?.match(/^https?:\/\/(?:www\.|m\.)?([^/]+)/i)?.[1];

    const avatar = (
        <Avatar alt={`Logo ${club.name}`} className="size-10">
            <AvatarImage source={{ uri: club.image }} />
            <AvatarFallback>
                <Text variant="label" tone="muted">
                    {getFirstLetters(club.name).slice(0, 2).toUpperCase()}
                </Text>
            </AvatarFallback>
        </Avatar>
    );

    // En-tête : nom du club puis date, comme "Nom · 14h" de X ; badge pour les
    // événements, et le partage à droite de la ligne (comme la croix de X)
    const header = (
        <View className="flex-row items-center gap-1.5">
            <Text variant="bodyBold" numberOfLines={1} className="shrink">
                {club.name}
            </Text>
            <Text variant="bodySmall" tone="muted" numberOfLines={1}>
                · {date}
            </Text>
            {type === "event" && (
                <Badge variant="secondary">
                    <Text>Événement</Text>
                </Badge>
            )}
            <Pressable
                onPress={sharePost}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Partager le post"
                className="ml-auto p-1"
            >
                <Icon
                    as={ShareIcon}
                    size={18}
                    className="text-muted-foreground"
                />
            </Pressable>
        </View>
    );

    const content = (
        <>
            <Text variant="subtitle">{title}</Text>
            {/* L'API renvoie des sauts de ligne réels ou échappés selon les posts */}
            {description.split(/\\n|\n/).map((line, index) => (
                <Text key={index}>{line}</Text>
            ))}

            {/* Média à son ratio naturel. Quand le post a un lien, l'image est la
            carte du lien (comme sur X) : un appui ouvre le lien, pas la visionneuse */}
            {imageUri && (
                <View>
                    <Pressable
                        onPress={
                            link ? openLink : () => setImageViewerVisible(true)
                        }
                        accessibilityRole="button"
                        accessibilityLabel={
                            link
                                ? `Ouvrir le lien : ${linkDomain ?? link}`
                                : "Voir l'image en grand"
                        }
                    >
                        <PostImage uri={imageUri} details={props.details} />
                        {link && (
                            <>
                                <View className="absolute bottom-2 left-2 max-w-[80%] rounded-md bg-black/70 px-2 py-1">
                                    <Text
                                        variant="bodySmall"
                                        numberOfLines={1}
                                        className="text-white"
                                    >
                                        {type === "event" ? "Réserver" : title}
                                    </Text>
                                </View>
                                <View className="absolute bottom-2 right-2 rounded-md bg-black/70 p-1.5">
                                    <Icon
                                        as={ExternalLink}
                                        size={14}
                                        className="text-white"
                                    />
                                </View>
                            </>
                        )}
                    </Pressable>
                    {link && linkDomain && (
                        <Text variant="bodySmall" tone="muted" className="mt-1">
                            From {linkDomain}
                        </Text>
                    )}
                </View>
            )}

            {/* Infos pratiques de l'événement ; l'adresse reste pour le détail */}
            {((props.details && address) ||
                info?.startTime ||
                info?.price ||
                info?.ageLimit) && (
                <View className="mt-1 flex-row flex-wrap gap-2">
                    {props.details && address ? (
                        <MetaChip icon={MapPin} label={address} />
                    ) : null}
                    {info?.startTime ? (
                        <MetaChip icon={Clock} label={info.startTime} />
                    ) : null}
                    {info?.price ? (
                        <MetaChip icon={Ticket} label={info.price} />
                    ) : null}
                    {info?.ageLimit ? (
                        <MetaChip icon={Cake} label={`${info.ageLimit} ans`} />
                    ) : null}
                </View>
            )}

            {/* Lien sans image : une petite carte plutôt qu'un bouton pleine largeur */}
            {link && !imageUri && (
                <Pressable
                    onPress={openLink}
                    accessibilityRole="button"
                    accessibilityLabel={`Ouvrir le lien : ${linkDomain ?? link}`}
                    className="border-border mt-1 flex-row items-center gap-2 rounded-xl border px-3 py-2.5"
                >
                    <Icon
                        as={ExternalLink}
                        size={16}
                        className="text-muted-foreground"
                    />
                    <Text
                        variant="bodySmall"
                        tone="muted"
                        numberOfLines={1}
                        className="flex-1"
                    >
                        {type === "event"
                            ? `Réserver — ${linkDomain ?? link}`
                            : (linkDomain ?? link)}
                    </Text>
                </Pressable>
            )}
        </>
    );

    const body = (
        <View className="flex-1 gap-2">
            {header}
            {content}
        </View>
    );

    // Visionneuse plein écran : un appui sur le fond ferme, comme sur X
    const imageViewer = imageUri && (
        <Modal
            visible={imageViewerVisible}
            transparent
            animationType="fade"
            onRequestClose={() => setImageViewerVisible(false)}
        >
            <Pressable
                onPress={() => setImageViewerVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Fermer l'image"
                className="flex-1 items-center justify-center bg-black"
            >
                <ExpoImage
                    source={{ uri: imageUri }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="contain"
                    cachePolicy="memory-disk"
                    accessibilityIgnoresInvertColors
                />
            </Pressable>
        </Modal>
    );

    // Page détail : même gabarit que le fil, le lien vit dans l'image ou la
    // petite carte (pas de bouton pleine largeur qui prend toute la place)
    // Détail : avatar et en-tête sur une ligne, puis le contenu sur toute
    // la largeur (l'image n'est plus rétrécie par la colonne de l'avatar)
    if (props.details) {
        return (
            <View className="gap-2 px-4 py-3">
                <View className="flex-row items-center gap-3">
                    {avatar}
                    <View className="flex-1">{header}</View>
                </View>
                {content}
                {imageViewer}
            </View>
        );
    }

    // Fil : tout le post est un appui vers le détail (comportement de X)
    return (
        <Pressable
            onPress={openDetails}
            accessibilityRole="button"
            accessibilityLabel={`${
                type === "event" ? "Événement" : "Post"
            } de ${club.name} : ${title}`}
            className="flex-row gap-3 px-4 py-3"
        >
            {avatar}
            {body}
            {imageViewer}
        </Pressable>
    );
}
