import { useTheme } from "@/providers/ThemeProvider";
import {
    Bell,
    Bookmark,
    Building2,
    CalendarDays,
    CalendarX,
    CircleQuestionMark,
    Download,
    Ellipsis,
    GraduationCap,
    Heart,
    House,
    Info,
    LogOut,
    Mail,
    MapPin,
    Moon,
    Plane,
    Plus,
    Repeat2,
    Settings,
    Share2,
    Sparkles,
    Sun,
    SunMoon,
    User,
    Users,
    type LucideIcon
} from "lucide-react-native";

// Jeu d'icônes Studysen : un nom par rôle, jamais par dessin.
// Trait arrondi de 2 pt (Lucide) ; variante pleine réservée à l'état actif (onglet, j'aime...).
export const APP_ICONS = {
    home: House,
    clubs: Users,
    school: GraduationCap,
    notifications: Bell,
    messages: Mail,
    create: Plus,
    like: Heart,
    repost: Repeat2,
    save: Bookmark,
    share: Share2,
    settings: Settings,
    help: CircleQuestionMark,
    logout: LogOut,
    more: Ellipsis,
    profile: User,
    about: Info,
    theme: SunMoon,
    light: Sun,
    dark: Moon,
    location: MapPin,
    city: Building2,
    calendar: CalendarDays,
    unavailability: CalendarX,
    international: Plane,
    update: Download,
    news: Sparkles
} satisfies Record<string, LucideIcon>;

export type AppIconName = keyof typeof APP_ICONS;

// Libellés français (légendes, lecteurs d'écran)
export const APP_ICON_LABELS: Record<AppIconName, string> = {
    home: "Accueil",
    clubs: "Clubs",
    school: "Scolarité",
    notifications: "Notifications",
    messages: "Messagerie",
    create: "Créer",
    like: "J'aime",
    repost: "Partager",
    save: "Enregistrer",
    share: "Partager",
    settings: "Paramètres",
    help: "Aide",
    logout: "Déconnexion",
    more: "Plus",
    profile: "Profil",
    about: "À propos",
    theme: "Thème",
    light: "Thème clair",
    dark: "Thème sombre",
    location: "Campus",
    city: "Ville",
    calendar: "Année scolaire",
    unavailability: "Indisponibilités",
    international: "International",
    update: "Mise à jour",
    news: "Nouveautés"
};

// Icônes dont la forme reste lisible une fois remplie (les autres restent au trait)
const FILLABLE: ReadonlySet<AppIconName> = new Set([
    "home",
    "school",
    "notifications",
    "like",
    "save",
    "profile",
    "clubs"
]);

export type AppIconProps = {
    name: AppIconName;
    size?: number;
    // Couleur explicite ; par défaut le texte du thème actif
    color?: string;
    // État actif : forme pleine quand l'icône s'y prête
    filled?: boolean;
    strokeWidth?: number;
    // Si absent, l'icône est décorative (ignorée par les lecteurs d'écran)
    accessibilityLabel?: string;
};

export function AppIcon({
    name,
    size = 24,
    color,
    filled = false,
    strokeWidth = 2,
    accessibilityLabel
}: AppIconProps) {
    const { colors } = useTheme();
    const tint = color ?? colors.foreground;
    const Glyph = APP_ICONS[name];
    const isFilled = filled && FILLABLE.has(name);

    return (
        <Glyph
            size={size}
            color={tint}
            fill={isFilled ? tint : "none"}
            strokeWidth={strokeWidth}
            accessible={accessibilityLabel !== undefined}
            accessibilityLabel={accessibilityLabel}
            accessibilityElementsHidden={accessibilityLabel === undefined}
            importantForAccessibility={
                accessibilityLabel === undefined ? "no-hide-descendants" : "yes"
            }
        />
    );
}
