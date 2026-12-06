import { useMemo, useState } from "react";
import { FlatList, Modal, Pressable, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Check, ChevronDown, Search, X } from "lucide-react-native";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Input } from "@/components/ui/input";
import { Text } from "@/components/ui/text";
import { useTheme } from "@/providers/ThemeProvider";

export type PickerOption = { value: string; label: string };

type OptionPickerProps = {
    // Titre de la feuille et nom lu par les lecteurs d'écran
    label: string;
    options: PickerOption[];
    value: string;
    onChange: (value: string) => void;
    placeholder?: string;
    // Erreur affichée : bordure rouge
    invalid?: boolean;
};

// Au-delà, la feuille propose une recherche (liste des pays...)
const SEARCH_FROM = 8;

// Sans accents ni majuscules : « coree » trouve « Corée »
const normalize = (text: string) =>
    text.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

// Champ de choix : ouvre une feuille avec la liste des options (et une recherche
// pour les longues listes). Remplace la liste déroulante, qui ne défile pas sur mobile.
export function OptionPicker({
    label,
    options,
    value,
    onChange,
    placeholder = "Choisir",
    invalid = false
}: OptionPickerProps) {
    const { colors } = useTheme();
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const selected = options.find((option) => option.value === value);

    const shown = useMemo(() => {
        const wanted = normalize(query.trim());
        return wanted
            ? options.filter((option) =>
                  normalize(option.label).includes(wanted)
              )
            : options;
    }, [options, query]);

    const close = () => {
        setOpen(false);
        setQuery("");
    };

    return (
        <>
            <Pressable
                onPress={() => setOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={`${label} : ${selected?.label ?? "non choisi"}`}
                accessibilityHint="Ouvre la liste des choix"
                className={`min-h-12 flex-row items-center gap-3 rounded-lg border bg-background px-4 active:opacity-70 ${
                    invalid ? "border-destructive" : "border-input"
                }`}
            >
                <Text
                    className="flex-1"
                    tone={selected ? "default" : "muted"}
                    numberOfLines={1}
                >
                    {selected?.label ?? placeholder}
                </Text>
                <Icon
                    as={ChevronDown}
                    className="size-5 text-muted-foreground"
                />
            </Pressable>

            <Modal
                visible={open}
                animationType="slide"
                presentationStyle="pageSheet"
                onRequestClose={close}
            >
                <SafeAreaView
                    className="flex-1"
                    style={{ backgroundColor: colors.background }}
                    edges={["top", "bottom"]}
                >
                    <View className="flex-row items-center gap-2 px-4 pb-2 pt-4">
                        <Text
                            variant="title"
                            className="flex-1"
                            numberOfLines={1}
                        >
                            {label}
                        </Text>
                        <Button
                            variant="ghost"
                            size="icon"
                            onPress={close}
                            accessibilityLabel="Fermer"
                        >
                            <Icon as={X} className="size-5 text-foreground" />
                        </Button>
                    </View>
                    {options.length > SEARCH_FROM && (
                        <View className="px-4 pb-2">
                            <Input
                                size="lg"
                                value={query}
                                onChangeText={setQuery}
                                placeholder="Rechercher"
                                autoCorrect={false}
                                clearButtonMode="while-editing"
                                returnKeyType="search"
                                accessibilityLabel={`Rechercher dans ${label}`}
                                leading={
                                    <Icon
                                        as={Search}
                                        className="size-5 text-muted-foreground"
                                    />
                                }
                            />
                        </View>
                    )}
                    <FlatList
                        data={shown}
                        keyExtractor={(option) => option.value}
                        keyboardShouldPersistTaps="handled"
                        keyboardDismissMode="on-drag"
                        contentContainerClassName="px-4 pb-6"
                        ListEmptyComponent={
                            <View className="items-center py-6">
                                <Text tone="muted">Aucun résultat</Text>
                            </View>
                        }
                        renderItem={({ item }) => {
                            const isSelected = item.value === value;
                            return (
                                <Pressable
                                    onPress={() => {
                                        onChange(item.value);
                                        close();
                                    }}
                                    accessibilityRole="radio"
                                    accessibilityState={{
                                        checked: isSelected
                                    }}
                                    className="min-h-12 flex-row items-center gap-3 border-b border-border active:opacity-60"
                                >
                                    <Text className="flex-1">{item.label}</Text>
                                    {isSelected && (
                                        <Icon
                                            as={Check}
                                            className="size-5 text-primary"
                                        />
                                    )}
                                </Pressable>
                            );
                        }}
                    />
                </SafeAreaView>
            </Modal>
        </>
    );
}
