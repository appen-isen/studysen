import { typography } from "@/constants/tokens";
import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// tailwind-merge doit savoir que text-body, text-title... sont des tailles de texte,
// sinon il les confond avec des couleurs (text-foreground) et en supprime une
const twMerge = extendTailwindMerge({
    extend: {
        classGroups: {
            "font-size": [{ text: Object.keys(typography.variants) }]
        }
    }
});

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}
