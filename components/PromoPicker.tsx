import { usePathname } from "expo-router";
import { ChoicePopup, type Choice } from "@/components/ChoicePopup";
import { usePromoChoice, useStudentInfo } from "@/hooks/useStudentInfo";
import useLaunchStore from "@/stores/launchStore";
import useProfileStore from "@/stores/profileStore";
import type { StudentProfile } from "@/utils/studentProfile";

// Valeur unique d'une promo dans la liste : "FISA3|Nantes"
function choiceValue(profile: StudentProfile): string {
    return `${profile.promo}|${profile.campus ?? ""}`;
}

// Fenêtre « Votre promo » : seules les lignes de type PROMOTION de « Mes
// inscriptions année en cours » sont proposées ; l'étudiant coche la sienne.
// `required` : choix obligatoire, rien de présélectionné, impossible à fermer.
export function PromoPopup({
    visible,
    onClose,
    required = false
}: {
    visible: boolean;
    onClose: () => void;
    required?: boolean;
}) {
    const { choices } = usePromoChoice();
    const { promo, campus } = useStudentInfo();
    const choosePromo = useProfileStore((state) => state.choosePromo);
    const options: Choice<string>[] = choices.map((choice) => ({
        value: choiceValue(choice),
        label: choice.promo,
        description: choice.campus
    }));
    return (
        <ChoicePopup
            visible={visible && options.length > 1}
            title={required ? "Choisissez votre promo" : "Votre promo"}
            choices={options}
            value={!required && promo ? choiceValue({ promo, campus }) : ""}
            onSelect={(value) => {
                const picked = choices.find((c) => choiceValue(c) === value);
                if (picked) choosePromo(picked);
            }}
            onClose={onClose}
            required={required}
        />
    );
}

// Choix obligatoire pour tout étudiant inscrit dans plusieurs promotions cette
// année : la fenêtre reste ouverte tant qu'il n'a pas choisi. Jamais
// par-dessus l'écran de lancement ni la fiche « Nouveautés » (elle s'ouvre
// juste après). Le choix reste modifiable dans Réglages.
export function PromoChoicePrompt() {
    const { shouldAsk } = usePromoChoice();
    const launchDone = useLaunchStore((state) => state.done);
    const pathname = usePathname();
    const otherSheetOpen = pathname === "/whats-new";
    return (
        <PromoPopup
            visible={shouldAsk && launchDone && !otherSheetOpen}
            onClose={() => {}}
            required
        />
    );
}
