import { create } from "zustand";
import useAbsencesStore from "@/stores/absencesStore";
import useSessionStore from "@/stores/sessionStore";
import { refreshAbsenceReminders, updateAbsences } from "./syncService";
import { getUserErrorMessage } from "@/webAurion/api/errors";
import { coveredAbsenceIds } from "@/utils/absences";
import type {
    UnavailabilityValues,
    UploadFile
} from "@/webAurion/utils/AbsenceUtils";

// Justification envoyée en arrière-plan : l'écran se ferme tout de suite,
// la page Indisponibilités montre l'avancement (envoi, réussite, échec)
export type PendingJustification = {
    draftKey: string; // brouillon à effacer en cas de réussite
    absenceId: string | null;
    values: UnavailabilityValues;
    status: "sending" | "sent" | "failed";
    error: string;
};

type JustificationState = {
    pending: PendingJustification | null;
    dismiss: () => void;
};

export const useJustificationStore = create<JustificationState>()((set) => ({
    pending: null,
    dismiss: () => set({ pending: null })
}));

// Justificatif gardé en mémoire seulement, pour « Réessayer »
let lastProof: UploadFile | undefined;
// Durée d'affichage de « Justification envoyée »
const SENT_VISIBLE_MS = 5000;
let sentTimer: ReturnType<typeof setTimeout> | null = null;

const update = (patch: Partial<PendingJustification>) => {
    const { pending } = useJustificationStore.getState();
    if (pending)
        useJustificationStore.setState({ pending: { ...pending, ...patch } });
};

// Lance l'envoi sans l'attendre ; un seul envoi à la fois
export function sendJustification({
    draftKey,
    absenceId,
    values,
    proof
}: {
    draftKey: string;
    absenceId: string | null;
    values: UnavailabilityValues;
    proof?: UploadFile;
}): boolean {
    const { pending } = useJustificationStore.getState();
    if (pending?.status === "sending") return false;
    if (sentTimer) clearTimeout(sentTimer);
    lastProof = proof;
    useJustificationStore.setState({
        pending: { draftKey, absenceId, values, status: "sending", error: "" }
    });
    void run();
    return true;
}

// Relance le dernier envoi échoué (même saisie, même justificatif)
export function retryJustification(): void {
    const { pending } = useJustificationStore.getState();
    if (pending?.status !== "failed") return;
    update({ status: "sending", error: "" });
    void run();
}

async function run() {
    const { pending } = useJustificationStore.getState();
    const { session } = useSessionStore.getState();
    if (!pending) return;
    try {
        if (!session) throw new Error("Session WebAurion absente");
        await session.submitUnavailability(pending.values, lastProof);
        lastProof = undefined;
        update({ status: "sent" });
        const absences = useAbsencesStore.getState();
        absences.clearDraft(pending.draftKey);
        // Justification envoyée pour toutes les absences de la période déclarée
        // (pas seulement celle d'où le formulaire a été ouvert) : plus de
        // bouton « Justifier » ni de rappel pour elles
        const covered = coveredAbsenceIds(absences.report?.absences ?? [], [
            {
                start: new Date(pending.values.start),
                end: new Date(pending.values.end)
            }
        ]);
        const justified = pending.absenceId
            ? [pending.absenceId, ...covered]
            : covered;
        if (justified.length > 0) {
            absences.markSubmitted(justified);
            void refreshAbsenceReminders();
        }
        void updateAbsences(true);
        sentTimer = setTimeout(() => {
            if (useJustificationStore.getState().pending?.status === "sent") {
                useJustificationStore.getState().dismiss();
            }
        }, SENT_VISIBLE_MS);
    } catch (cause) {
        console.warn("Unavailability submission failed:", cause);
        // Le brouillon est gardé : « Modifier » rouvre la saisie
        update({
            status: "failed",
            error: getUserErrorMessage(
                cause,
                "L'envoi a échoué. Réessayez dans quelques instants.",
                {
                    server: "WebAurion a rencontré une erreur pendant l'envoi. Vérifiez sur WebAurion que la demande n'a pas été enregistrée, puis réessayez.",
                    timeout:
                        "WebAurion met trop de temps à répondre. Vérifiez sur WebAurion que la demande n'a pas été enregistrée avant de réessayer."
                }
            )
        });
    }
}
