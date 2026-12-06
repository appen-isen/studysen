import { View } from "react-native";
import * as ImagePicker from "expo-image-picker";
import { File } from "expo-file-system";
import { FileText, Image as ImageIcon, X } from "lucide-react-native";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { Text } from "@/components/ui/text";
import type { UploadFile } from "@/webAurion/utils/AbsenceUtils";

// Taille maximale d'un justificatif (limite prudente : WebAurion n'en annonce pas)
export const MAX_PROOF_MB = 10;

export type Proof = UploadFile & { size: number };

type ProofPickerProps = {
    proof: Proof | null;
    onChange: (proof: Proof | null) => void;
    // Message à montrer (fichier trop lourd, format refusé...)
    onError: (message: string) => void;
};

// Justificatif à joindre : photo de la galerie ou fichier (PDF, JPG, PNG)
export function ProofPicker({ proof, onChange, onError }: ProofPickerProps) {
    const keep = async (file: File, name: string, type: string) => {
        const size = file.size ?? 0;
        if (size > MAX_PROOF_MB * 1024 * 1024) {
            onError(`Le fichier dépasse ${MAX_PROOF_MB} Mo.`);
            return;
        }
        onChange({ name, type, size, bytes: await file.bytes() });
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
            await keep(new File(asset.uri), `${base}.jpg`, "image/jpeg");
        } catch {
            onError("Impossible d'ouvrir vos photos.");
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
            if (!["pdf", "png", "jpg", "jpeg"].includes(extension ?? "")) {
                onError("Formats acceptés : PDF, JPG ou PNG.");
                return;
            }
            const type =
                extension === "pdf"
                    ? "application/pdf"
                    : extension === "png"
                      ? "image/png"
                      : "image/jpeg";
            await keep(file, file.name.replace(/\.jpeg$/i, ".jpg"), type);
        } catch {
            onError("Impossible d'ouvrir ce fichier.");
        }
    };

    if (proof) {
        return (
            <View className="min-h-12 flex-row items-center gap-3 rounded-lg border border-input px-4">
                <Icon as={FileText} className="size-5 text-muted-foreground" />
                <Text className="flex-1" numberOfLines={1}>
                    {proof.name}
                </Text>
                <Button
                    variant="ghost"
                    size="icon"
                    onPress={() => onChange(null)}
                    accessibilityLabel="Retirer le justificatif"
                >
                    <Icon as={X} className="size-5 text-foreground" />
                </Button>
            </View>
        );
    }
    return (
        <View className="flex-row gap-2">
            <Button variant="outline" className="flex-1" onPress={pickPhoto}>
                <Icon as={ImageIcon} className="size-4 text-foreground" />
                <Text>Photo</Text>
            </Button>
            <Button variant="outline" className="flex-1" onPress={pickFile}>
                <Icon as={FileText} className="size-4 text-foreground" />
                <Text>Fichier</Text>
            </Button>
        </View>
    );
}
