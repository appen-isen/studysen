import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { FileText, Image as ImageIcon, X } from "lucide-react-native";
import { Page, PageHeader } from "@/components/Page";
import { DateTimeField } from "@/components/DateTimeField";
import { FieldLabel } from "@/components/FieldLabel";
import { ConfirmModal, ErrorModal } from "@/components/Modals";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { sendJustification } from "@/services/justification";
import useAbsencesStore from "@/stores/absencesStore";
import { peekCache } from "@/stores/cacheStore";
import useSessionStore from "@/stores/sessionStore";
import { getUnavailabilityFormInfo } from "@/services/webaurionCache";
import {
    ABSENCE_KIND_LABEL,
    absenceWindow,
    formatAbsenceDay,
    formatTimeRange
} from "@/utils/absences";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import {
    EVALUATION_LABEL,
    type UnavailabilityFormInfo,
    type UploadFile
} from "@/webAurion/utils/AbsenceUtils";

// Taille maximale d'un justificatif (limite prudente : WebAurion n'en annonce pas)
const MAX_PROOF_MB = 10;

type Proof = UploadFile & { size: number };

// Tant que le formulaire WebAurion n'est pas lu : les champs obligatoires connus à l'ISEN Ouest
const DEFAULT_REQUIRED: UnavailabilityFormInfo["required"] = {
    start: true,
    end: true,
    reason: true,
    comment: true,
    proof: false
};

// Déclaration d'indisponibilité WebAurion ; avec ?absence=<id>, préremplie pour justifier une absence
export default function Justify() {
    const router = useRouter();
    const { absence: absenceId } = useLocalSearchParams<{ absence?: string }>();
    const session = useSessionStore((state) => state.session);
    const absence = useAbsencesStore(
        (state) =>
            state.report?.absences.find((item) => item.id === absenceId) ?? null
    );
    const initial = useMemo(() => absenceWindow(absence), [absence]);
    // Saisie gardée d'une visite précédente (jusqu'à l'envoi réussi)
    const draftKey = absenceId ?? "new";
    const [draft] = useState(
        () => useAbsencesStore.getState().drafts[draftKey] ?? null
    );

    const [start, setStart] = useState(() =>
        draft ? new Date(draft.start) : initial.start
    );
    const [end, setEnd] = useState(() =>
        draft ? new Date(draft.end) : initial.end
    );
    // Formulaire WebAurion déjà lu (motifs, champs obligatoires) : affiché tout
    // de suite, sans attendre WebAurion
    const [formInfo, setFormInfo] = useState<UnavailabilityFormInfo | null>(
        () => peekCache("unavailabilityForm")?.data ?? null
    );
    const [reason, setReason] = useState(
        () => draft?.reason ?? formInfo?.defaultReason ?? ""
    );
    const [comment, setComment] = useState(draft?.comment ?? "");
    const [evaluation, setEvaluation] = useState(draft?.evaluation ?? false);
    const [proof, setProof] = useState<Proof | null>(null);
    const [confirmVisible, setConfirmVisible] = useState(false);
    const [error, setError] = useState("");

    // L'absence arrive après le premier rendu quand la page s'ouvre depuis une notification :
    // la période suit alors le créneau de l'absence
    const [shownWindow, setShownWindow] = useState(initial);
    // (sauf si un brouillon donne déjà la période)
    if (shownWindow !== initial) {
        setShownWindow(initial);
        if (!draft) {
            setStart(initial.start);
            setEnd(initial.end);
        }
    }

    // Brouillon enregistré à chaque modification (après une courte pause) ;
    // supprimé si la saisie revient à son état de départ
    useEffect(() => {
        const timer = setTimeout(() => {
            const { saveDraft, clearDraft } = useAbsencesStore.getState();
            const untouched =
                !comment.trim() &&
                !evaluation &&
                start.getTime() === initial.start.getTime() &&
                end.getTime() === initial.end.getTime();
            if (untouched) {
                clearDraft(draftKey);
                return;
            }
            saveDraft(draftKey, {
                start: start.toISOString(),
                end: end.toISOString(),
                reason,
                comment,
                evaluation,
                updatedAt: Date.now()
            });
        }, 400);
        return () => clearTimeout(timer);
    }, [draftKey, start, end, reason, comment, evaluation, initial]);

    // Motifs, champs obligatoires et aides de WebAurion (lus sur un formulaire vierge)
    const loadReasons = useCallback(() => {
        if (!session) return;
        // Cache récent : aucune requête ; sinon relecture (ou celle déjà
        // lancée par le préchargement de la page Indisponibilités)
        getUnavailabilityFormInfo()
            .then((info) => {
                setFormInfo(info);
                // Motif du brouillon s'il existe toujours, sinon même
                // présélection que le formulaire WebAurion
                setReason((current) =>
                    info.reasonOptions.some((o) => o.value === current)
                        ? current
                        : info.defaultReason || current
                );
            })
            // Le motif par défaut reste coché ; l'envoi relira le formulaire
            .catch((cause) =>
                console.warn("Motifs WebAurion indisponibles :", cause)
            );
    }, [session]);
    useEffect(loadReasons, [loadReasons]);

    const reasons = formInfo?.reasonOptions ?? null;
    // Motif par défaut de WebAurion, coché tant que la liste n'est pas lue
    // (ou si elle ne peut pas l'être) : l'envoi utilisera celui du formulaire
    const shownReasons =
        reasons && reasons.length > 0
            ? reasons
            : [{ value: "", label: "En cours de validation" }];
    const required = formInfo?.required ?? DEFAULT_REQUIRED;
    const evaluationLabel = formInfo?.evaluationLabel ?? EVALUATION_LABEL;
    const endBeforeStart = end.getTime() <= start.getTime();
    const ready =
        !!session &&
        (!required.comment || comment.trim().length > 0) &&
        (!required.proof || !!proof) &&
        !endBeforeStart;

    const keepProof = async (file: File, name: string, type: string) => {
        const size = file.size ?? 0;
        if (size > MAX_PROOF_MB * 1024 * 1024) {
            setError(`Le fichier dépasse ${MAX_PROOF_MB} Mo.`);
            return;
        }
        setProof({ name, type, size, bytes: await file.bytes() });
    };

    const pickPhoto = async () => {
        try {
            const result = await ImagePicker.launchImageLibraryAsync({
                mediaTypes: ["images"],
                quality: 0.8 // exporté en JPEG, format accepté par WebAurion
            });
            if (result.canceled) return;
            const asset = result.assets[0];
            const base = (asset.fileName ?? "justificatif").replace(
                /\.\w+$/,
                ""
            );
            await keepProof(new File(asset.uri), `${base}.jpg`, "image/jpeg");
        } catch {
            setError("Impossible d'ouvrir vos photos.");
        }
    };

    const pickFile = async () => {
        try {
            const result = await File.pickFileAsync({
                mimeTypes: ["application/pdf", "image/jpeg", "image/png"]
            });
            if (result.canceled) return;
            const file = result.result;
            const extension = file.name.split(".").pop()?.toLowerCase();
            const type =
                extension === "pdf"
                    ? "application/pdf"
                    : extension === "png"
                      ? "image/png"
                      : "image/jpeg";
            if (!["pdf", "png", "jpg", "jpeg"].includes(extension ?? "")) {
                setError("Formats acceptés : PDF, JPG ou PNG.");
                return;
            }
            await keepProof(file, file.name.replace(/\.jpeg$/i, ".jpg"), type);
        } catch {
            setError("Impossible d'ouvrir ce fichier.");
        }
    };

    // Envoi en arrière-plan : l'écran se ferme tout de suite, la page
    // Indisponibilités suit l'envoi (et propose de réessayer en cas d'échec)
    const submit = () => {
        if (!session || !ready) return;
        const started = sendJustification({
            draftKey,
            absenceId: absence?.id ?? null,
            values: {
                start,
                end,
                reason,
                comment: comment.trim(),
                evaluation
            },
            proof: proof ?? undefined
        });
        if (!started) {
            setError("Une justification est déjà en cours d'envoi.");
            return;
        }
        if (router.canGoBack()) router.back();
        else router.navigate("/absences");
    };

    return (
        <Page scrollable avoidKeyboard keyboardDismissMode="on-drag">
            <View
                className="w-full gap-6 self-center pb-8"
                style={{ maxWidth: getResponsiveMaxWidth() }}
            >
                <PageHeader
                    title={
                        absence
                            ? "Justifier une absence"
                            : "Déclarer une indisponibilité"
                    }
                    returnTo="Indisponibilités"
                />

                {absence && (
                    <View className="gap-1 rounded-xl border border-border bg-card p-4 dark:bg-transparent">
                        <Text variant="label" className="capitalize">
                            {formatAbsenceDay(absence)}
                            {formatTimeRange(absence)
                                ? ` · ${formatTimeRange(absence)}`
                                : ""}
                        </Text>
                        <Text variant="bodyMedium">
                            {absence.course || absence.discipline}
                        </Text>
                        <Text variant="bodySmall" tone="muted">
                            {ABSENCE_KIND_LABEL[absence.kind]}
                        </Text>
                    </View>
                )}

                {!session && (
                    <Text tone="destructive">
                        Connexion à WebAurion nécessaire : vérifiez votre réseau
                        puis rouvrez cette page.
                    </Text>
                )}

                {/* Aide générale rédigée par l'ISEN dans WebAurion, et légende de l'étoile */}
                <View className="gap-1">
                    {!!formInfo?.description && (
                        <Text tone="muted">{formInfo.description}</Text>
                    )}
                    <Text variant="bodySmall" tone="muted">
                        <Text variant="bodySmall" tone="destructive">
                            *
                        </Text>{" "}
                        Champ obligatoire
                    </Text>
                </View>

                <View className="gap-3">
                    <DateTimeField
                        label="Début"
                        required={required.start}
                        value={start}
                        onChange={setStart}
                    />
                    <DateTimeField
                        label="Fin"
                        required={required.end}
                        value={end}
                        onChange={setEnd}
                        minimumDate={start}
                    />
                    <Text variant="bodySmall" tone="muted">
                        Période pendant laquelle vous étiez absent·e.
                    </Text>
                    {endBeforeStart && (
                        <Text tone="destructive">
                            La fin doit suivre le début.
                        </Text>
                    )}
                </View>

                <View className="gap-2">
                    <FieldLabel
                        label="Motif"
                        required={required.reason}
                        hint="Motif proposé par l'ISEN."
                    />
                    {
                        <View className="gap-2" accessibilityRole="radiogroup">
                            {shownReasons.map((option) => {
                                const selected =
                                    option.value === reason ||
                                    (option.value === "" && !reason);
                                return (
                                    <Pressable
                                        key={option.value}
                                        onPress={() => setReason(option.value)}
                                        accessibilityRole="radio"
                                        accessibilityState={{
                                            checked: selected
                                        }}
                                        className={`min-h-12 flex-row items-center gap-3 rounded-lg border px-4 ${
                                            selected
                                                ? "border-primary bg-accent dark:bg-transparent"
                                                : "border-input"
                                        }`}
                                    >
                                        <View
                                            className={`size-5 items-center justify-center rounded-full border-2 ${
                                                selected
                                                    ? "border-primary"
                                                    : "border-input"
                                            }`}
                                        >
                                            {selected && (
                                                <View className="size-2.5 rounded-full bg-primary" />
                                            )}
                                        </View>
                                        <Text className="flex-1">
                                            {option.label}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    }
                </View>

                {/* Case « Une évaluation est planifiée » du formulaire ISEN */}
                <Pressable
                    onPress={() => setEvaluation((checked) => !checked)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: evaluation }}
                    accessibilityLabel={evaluationLabel}
                    className="min-h-12 flex-row items-center gap-3"
                >
                    <Checkbox
                        checked={evaluation}
                        onCheckedChange={setEvaluation}
                        className="size-5"
                    />
                    <Text className="flex-1">{evaluationLabel}</Text>
                </Pressable>

                <View className="gap-2">
                    <FieldLabel
                        label="Commentaire"
                        required={required.comment}
                        hint="Expliquez brièvement la raison de l'absence."
                        nativeID="comment-label"
                    />
                    <Input
                        accessibilityLabelledBy="comment-label"
                        value={comment}
                        onChangeText={setComment}
                        placeholder="Ex. : rendez-vous médical"
                        multiline
                        textAlignVertical="top"
                        className="h-28 py-3"
                    />
                </View>

                <View className="gap-2">
                    <FieldLabel
                        label="Justificatif"
                        required={required.proof}
                        hint={
                            formInfo?.proofDescription ||
                            "Certificat médical, convocation… en PDF ou en image."
                        }
                    />
                    {proof ? (
                        <View className="min-h-12 flex-row items-center gap-3 rounded-lg border border-input px-4">
                            <Icon
                                as={FileText}
                                className="size-5 text-muted-foreground"
                            />
                            <Text className="flex-1" numberOfLines={1}>
                                {proof.name}
                            </Text>
                            <Button
                                variant="ghost"
                                size="icon"
                                onPress={() => setProof(null)}
                                accessibilityLabel="Retirer le justificatif"
                            >
                                <Icon
                                    as={X}
                                    className="size-5 text-foreground"
                                />
                            </Button>
                        </View>
                    ) : (
                        <View className="flex-row gap-2">
                            <Button
                                variant="outline"
                                className="flex-1"
                                onPress={pickPhoto}
                            >
                                <Icon
                                    as={ImageIcon}
                                    className="size-4 text-foreground"
                                />
                                <Text>Photo</Text>
                            </Button>
                            <Button
                                variant="outline"
                                className="flex-1"
                                onPress={pickFile}
                            >
                                <Icon
                                    as={FileText}
                                    className="size-4 text-foreground"
                                />
                                <Text>Fichier</Text>
                            </Button>
                        </View>
                    )}
                </View>

                <Button
                    size="lg"
                    disabled={!ready}
                    onPress={() => setConfirmVisible(true)}
                >
                    <Text>Envoyer</Text>
                </Button>
            </View>

            <ConfirmModal
                visible={confirmVisible}
                setVisible={setConfirmVisible}
                message="Votre déclaration sera enregistrée dans WebAurion."
                onConfirm={submit}
            />
            <ErrorModal
                visible={!!error}
                setVisible={(visible) => !visible && setError("")}
                message={error}
            />
        </Page>
    );
}
