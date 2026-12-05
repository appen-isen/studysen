import Svg, { Circle, Path } from "react-native-svg";
import type { AvatarKind } from "@/utils/avatar";

// Mélange de deux couleurs hexadécimales (#RRGGBB), t = 0 → a, t = 1 → b
function blend(a: string, b: string, t: number): string {
    const channel = (hex: string, i: number) =>
        parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return `#${[0, 1, 2]
        .map((i) =>
            Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * t)
                .toString(16)
                .padStart(2, "0")
        )
        .join("")}`;
}

const SHOULDERS = "M16 100 C16 76 32 64 50 64 C68 64 84 76 84 100 Z";

// Silhouette par défaut (photo absente ou masquée) : homme, femme ou neutre.
// Couleurs pleines : cheveux dans la couleur du texte, visage et corps entre
// le fond et le texte, pour que les formes restent lisibles dans les deux thèmes.
export function DefaultAvatar({
    kind,
    size,
    background,
    foreground
}: {
    kind: AvatarKind;
    size: number;
    background: string;
    foreground: string;
}) {
    const skin = blend(background, foreground, 0.72);
    const hair = foreground;

    return (
        <Svg width={size} height={size} viewBox="0 0 100 100">
            {kind === "male" ? (
                <>
                    <Path d={SHOULDERS} fill={skin} />
                    {/* Col de chemise */}
                    <Path d="M41 64 L50 77 L59 64 Z" fill={background} />
                    <Circle cx={50} cy={41} r={16} fill={skin} />
                    {/* Cheveux courts */}
                    <Path
                        d="M33.5 40 C32 26 40 19 51 19 C61 19 68 25 67 37 C66 40 66 41 66.5 42 C64 35 60 31 54 31 C50 34 42 35 37 33 C35 35 34 37 33.5 40 Z"
                        fill={hair}
                    />
                </>
            ) : kind === "female" ? (
                <>
                    {/* Cheveux longs jusqu'aux épaules */}
                    <Path
                        d="M31 76 C24 64 25 46 29 34 C33 22 41 16 50 16 C59 16 67 22 71 34 C75 46 76 64 69 76 C64 72 61 70 59 67 L41 67 C39 70 36 72 31 76 Z"
                        fill={hair}
                    />
                    <Path
                        d="M18 100 C18 78 32 67 50 67 C68 67 82 78 82 100 Z"
                        fill={skin}
                    />
                    <Circle cx={50} cy={43} r={14.5} fill={skin} />
                    {/* Frange */}
                    <Path
                        d="M35.5 41 C36 31 42 26 50 26 C57.5 26 63.5 30 64.5 38 C59 36 53 32 48.5 28.5 C45.5 33.5 41 38 35.5 41 Z"
                        fill={hair}
                    />
                </>
            ) : (
                <>
                    <Circle cx={50} cy={40} r={17} fill={skin} />
                    <Path d={SHOULDERS} fill={skin} />
                </>
            )}
        </Svg>
    );
}
