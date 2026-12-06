import { useCallback, useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useRouter } from "expo-router";
import { DateTimeField } from "@/components/DateTimeField";
import { FieldLabel } from "@/components/FieldLabel";
import { ConfirmModal, ErrorModal, SuccessModal } from "@/components/Modals";
import { OptionPicker } from "@/components/OptionPicker";
import { Page, PageHeader } from "@/components/Page";
import { ProofPicker, type Proof } from "@/components/ProofPicker";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Text } from "@/components/ui/text";
import useInternationalStore, {
    restoreDraftValues,
    sameValues
} from "@/stores/internationalStore";
import { peekCache } from "@/stores/cacheStore";
import useSessionStore from "@/stores/sessionStore";
import {
    getInternationalFormInfo,
    getInternationalPeriods
} from "@/services/webaurionCache";
import { getResponsiveMaxWidth } from "@/utils/responsive";
import { getUserErrorMessage } from "@/webAurion/api/errors";
import {
    missingEventFields,
    weeksBetween,
    type EventField,
    type EventFormInfo,
    type EventValues
} from "@/webAurion/utils/InternationalUtils";

// Liste « Type de justificatif » : affichée avec l'envoi du justificatif
const isProofType = (field: EventField) =>
    field.kind === "select" && /justificatif|proof/i.test(field.label);

const startOfToday = () => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return today;
};

// Valeurs de départ : aujourd'hui → dans une semaine, choix unique présélectionné
function initialValues(fields: EventField[]): EventValues {
    const start = startOfToday();
    const end = new Date(start.getTime() + 7 * 86_400_000);
    const values: EventValues = {};
    for (const field of fields) {
        if (field.kind === "date") {
            values[field.name] = field.role === "end" ? end : start;
        } else if (field.kind === "select" && field.options.length === 1) {
            values[field.name] = field.options[0].value;
        } else if (field.role === "weeks") {
            values[field.name] = String(weeksBetween(start, end));
        }
    }
    return values;
}

// Saisie de départ d'un formulaire, complétée par le brouillon s'il existe
function prepareForm(form: EventFormInfo) {
    const baseline = initialValues(form.fields);
    const draft = useInternationalStore.getState().draft;
    return {
        baseline,
        values: draft
            ? { ...baseline, ...restoreDraftValues(draft, form.fields) }
            : baseline,
        weeksEdited: draft?.weeksEdited === true
    };
}

// « Saisir une période FISE » : formulaire WebAurion, champ par champ
export default function InternationalNew() {
    const router = useRouter();
    const session = useSessionStore((state) => state.session);
    // Formulaire déjà lu (cache) : la page s'affiche tout de suite, avec la
    // saisie de départ et le brouillon éventuel
    const [initial] = useState(() => {
        const cached = peekCache("internationalForm")?.data;
        return cached ? { info: cached, ...prepareForm(cached) } : null;
    });
    const [info, setInfo] = useState<EventFormInfo | null>(
        initial?.info ?? null
    );
    const [loadError, setLoadError] = useState("");
    const [values, setValues] = useState<EventValues>(initial?.values ?? {});
    // Saisie de départ (sans brouillon) : revenir à elle efface le brouillon
    const [baseline, setBaseline] = useState<EventValues | null>(
        initial?.baseline ?? null
    );
    // Durée modifiée à la main : on ne la recalcule plus depuis les dates
    const [weeksEdited, setWeeksEdited] = useState(
        initial?.weeksEdited ?? false
    );
    // Saisie déjà préparée : une relecture plus récente ne l'efface pas
    const initialized = useRef(initial !== null);
    const [proof, setProof] = useState<Proof | null>(null);
    const [missing, setMissing] = useState<string[]>([]);
    const [sending, setSending] = useState(false);
    const [confirmVisible, setConfirmVisible] = useState(false);
    const [successVisible, setSuccessVisible] = useState(false);
    const [error, setError] = useState("");

    // Onglet sans historique : retour explicite à la liste des périodes
    const backToList = () => router.navigate("/international");

    const load = useCallback(() => {
        if (!session) return;
        // Cache récent : aucune requête ; sinon relecture (ou celle déjà
        // lancée par le préchargement de « Moi à l'international »)
        getInternationalFormInfo()
            .then((form) => {
                setInfo(form);
                if (initialized.current) return;
                initialized.current = true;
                const prepared = prepareForm(form);
                setBaseline(prepared.baseline);
                setValues(prepared.values);
                setWeeksEdited(prepared.weeksEdited);
            })
            .catch((cause) => {
                console.warn("International form unavailable:", cause);
                // Formulaire en cache déjà affiché : l'envoi le relira
                if (initialized.current) return;
                setLoadError(
                    getUserErrorMessage(
                        cause,
                        "Le formulaire n'a pas pu être chargé. Réessayez."
                    )
                );
            });
    }, [session]);
    useEffect(load, [load]);

    // Brouillon enregistré à chaque modification (après une courte pause) ;
    // supprimé si la saisie revient à son état de départ
    useEffect(() => {
        if (!baseline) return;
        const timer = setTimeout(() => {
            const { saveDraft, clearDraft } = useInternationalStore.getState();
            if (sameValues(values, baseline) && !weeksEdited) clearDraft();
            else saveDraft(values, weeksEdited);
        }, 400);
        return () => clearTimeout(timer);
    }, [values, weeksEdited, baseline]);

    const fields = info?.fields ?? [];
    const startField = fields.find((field) => field.role === "start");
    const endField = fields.find((field) => field.role === "end");
    const weeksField = fields.find((field) => field.role === "weeks");
    const proofType = fields.find(isProofType);
    const shown = fields.filter((field) => field !== proofType);

    const setValue = (field: EventField, value: string | Date) => {
        setMissing((current) =>
            current.filter((label) => label !== field.label)
        );
        setValues((current) => {
            const next = { ...current, [field.name]: value };
            // Durée recalculée quand les dates changent (sauf saisie manuelle)
            const start = startField && next[startField.name];
            const end = endField && next[endField.name];
            if (
                weeksField &&
                !weeksEdited &&
                field.kind === "date" &&
                start instanceof Date &&
                end instanceof Date
            ) {
                next[weeksField.name] = String(weeksBetween(start, end));
            }
            return next;
        });
    };

    const review = () => {
        const empty = missingEventFields(fields, values);
        setMissing(empty);
        if (empty.length) {
            setError(`À compléter : ${empty.join(", ")}.`);
            return;
        }
        setConfirmVisible(true);
    };

    const submit = async () => {
        if (!session) return;
        setSending(true);
        try {
            await session.submitInternationalPeriod(values, proof ?? undefined);
            setSuccessVisible(true);
            useInternationalStore.getState().clearDraft();
            // Liste relue tout de suite : la nouvelle période y sera au retour
            getInternationalPeriods({ force: true }).catch((cause) =>
                console.warn("International periods refresh failed:", cause)
            );
        } catch (cause) {
            console.warn("International period submission failed:", cause);
            setError(
                getUserErrorMessage(
                    cause,
                    "L'envoi a échoué. Réessayez dans quelques instants.",
                    {
                        server: "WebAurion a rencontré une erreur pendant l'envoi. Vérifiez dans « Mes périodes réalisées » que la période n'a pas été enregistrée, puis réessayez plus tard."
                    }
                )
            );
        } finally {
            setSending(false);
        }
    };

    const renderField = (field: EventField) => {
        const value = values[field.name];
        const invalid = missing.includes(field.label);
        if (field.kind === "date") {
            const date = value instanceof Date ? value : startOfToday();
            const start = startField && values[startField.name];
            return (
                <DateTimeField
                    key={field.name}
                    mode="date"
                    label={field.label}
                    required={field.required}
                    value={date}
                    minimumDate={
                        field.role === "end" && start instanceof Date
                            ? start
                            : undefined
                    }
                    onChange={(next) => setValue(field, next)}
                />
            );
        }
        const text = typeof value === "string" ? value : "";
        return (
            <View key={field.name} className="gap-2">
                <FieldLabel
                    label={field.label}
                    required={field.required}
                    nativeID={`${field.name}-label`}
                    hint={
                        field.role === "weeks"
                            ? "Calculée depuis les dates, modifiable."
                            : undefined
                    }
                />
                {field.kind === "select" ? (
                    <OptionPicker
                        label={field.label}
                        options={field.options}
                        value={text}
                        invalid={invalid}
                        onChange={(next) => setValue(field, next)}
                    />
                ) : (
                    <Input
                        size="lg"
                        accessibilityLabelledBy={`${field.name}-label`}
                        value={text}
                        aria-invalid={invalid}
                        onChangeText={(next) => {
                            if (field.role === "weeks") setWeeksEdited(true);
                            setValue(field, next);
                        }}
                        multiline={field.kind === "textarea"}
                        textAlignVertical={
                            field.kind === "textarea" ? "top" : undefined
                        }
                        keyboardType={
                            field.role === "weeks"
                                ? "number-pad"
                                : /site|web|url/i.test(field.label)
                                  ? "url"
                                  : "default"
                        }
                        autoCapitalize={
                            /site|web|url/i.test(field.label)
                                ? "none"
                                : "sentences"
                        }
                        className={`${field.kind === "textarea" ? "h-28 py-3" : ""} ${
                            invalid ? "border-destructive" : ""
                        }`}
                    />
                )}
            </View>
        );
    };

    // Champs dans l'ordre de WebAurion, avec un titre à chaque nouvelle section
    const body = shown.map((field, index) => {
        const heading =
            field.section && field.section !== shown[index - 1]?.section
                ? field.section
                : null;
        return (
            <View key={field.name} className="gap-4">
                {heading && <Text variant="subtitle">{heading}</Text>}
                {renderField(field)}
            </View>
        );
    });

    return (
        <Page scrollable avoidKeyboard keyboardDismissMode="on-drag">
            <View
                className="w-full gap-6 self-center pb-8"
                style={{ maxWidth: getResponsiveMaxWidth() }}
            >
                <PageHeader
                    title="Partir à l'international"
                    returnTo="Moi à l'international"
                    onBack={backToList}
                />

                {!session ? (
                    <Text tone="muted">
                        Hors ligne : connectez-vous à WebAurion pour déclarer
                        une période.
                    </Text>
                ) : loadError ? (
                    <View className="gap-3">
                        <Text tone="destructive">{loadError}</Text>
                        <Button
                            variant="outline"
                            onPress={() => {
                                setLoadError("");
                                load();
                            }}
                        >
                            <Text>Réessayer</Text>
                        </Button>
                    </View>
                ) : !info ? (
                    <View className="gap-4">
                        {[0, 1, 2, 3].map((key) => (
                            <Skeleton
                                key={key}
                                className="h-12 w-full rounded-lg"
                            />
                        ))}
                    </View>
                ) : (
                    <>
                        <Text variant="bodySmall" tone="muted">
                            <Text variant="bodySmall" tone="destructive">
                                *
                            </Text>{" "}
                            Champ obligatoire
                        </Text>
                        {body}

                        {(info.acceptsProof || proofType) && (
                            <View className="gap-4">
                                <Text variant="subtitle">Justificatif</Text>
                                {proofType && renderField(proofType)}
                                {info.acceptsProof && (
                                    <View className="gap-2">
                                        <FieldLabel
                                            label="Document"
                                            required={false}
                                            hint="Convention, contrat, attestation… Peut attendre l'accord du responsable."
                                        />
                                        <ProofPicker
                                            proof={proof}
                                            onChange={setProof}
                                            onError={setError}
                                        />
                                    </View>
                                )}
                            </View>
                        )}

                        <Button size="lg" disabled={sending} onPress={review}>
                            <Text>{sending ? "Envoi…" : "Envoyer"}</Text>
                        </Button>
                    </>
                )}
            </View>

            <ConfirmModal
                visible={confirmVisible}
                setVisible={setConfirmVisible}
                message="Votre période sera enregistrée dans WebAurion et transmise au responsable."
                onConfirm={submit}
            />
            <SuccessModal
                visible={successVisible}
                setVisible={(visible) => {
                    setSuccessVisible(visible);
                    if (!visible) backToList();
                }}
                message="Période envoyée. Suivez sa validation dans « Mes périodes réalisées »."
            />
            <ErrorModal
                visible={!!error}
                setVisible={(visible) => !visible && setError("")}
                message={error}
            />
        </Page>
    );
}
