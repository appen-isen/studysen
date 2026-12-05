import { Platform } from "react-native";

// Avertissements de dépendances, masqués en développement (comparaison exacte du message).
if (__DEV__ && (Platform.OS === "android" || Platform.OS === "ios")) {
    const ignoredWarnings = new Set([
        // Bottom Sheet 5.2.14 passes web dependency arrays to native Reanimated hooks.
        // Remove once https://github.com/gorhom/react-native-bottom-sheet/issues/2785 is fixed.
        "[Reanimated] Dependencies should only be used on the web and are always ignored on native. Check DevTools to see the offending code.",
        // NativeWind (react-native-css-interop 0.2.7) reads ImageBackground at startup to
        // register it, which triggers React Native's deprecation getter. The app never uses it.
        // Remove when NativeWind stops touching ImageBackground.
        "ImageBackground is deprecated and will be removed in a future release. Use a View with an absolutely positioned Image instead. See https://reactnative.dev/docs/imagebackground"
    ]);
    const warn = console.warn.bind(console);

    console.warn = (...args) => {
        if (args.length === 1 && ignoredWarnings.has(args[0])) {
            return;
        }
        warn(...args);
    };
}

// Enregistrement de la tâche headless des widgets Android. Doit être fait de
// façon synchrone, avant tout le reste, car le système peut relancer un
// bundle JS "froid" (app fermée) juste pour rafraîchir un widget.
if (Platform.OS === "android") {
    const {
        registerWidgetTaskHandler
    } = require("react-native-android-widget");
    const {
        widgetTaskHandler
    } = require("./widgets/android/widgetTaskHandler");
    registerWidgetTaskHandler(widgetTaskHandler);
}

require("expo-router/entry");
