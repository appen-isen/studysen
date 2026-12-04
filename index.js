import { Platform } from "react-native";

// Bottom Sheet 5.2.14 passes web dependency arrays to native Reanimated hooks.
// Remove this filter once https://github.com/gorhom/react-native-bottom-sheet/issues/2785 is fixed.
if (__DEV__ && (Platform.OS === "android" || Platform.OS === "ios")) {
    const dependencyWarning =
        "[Reanimated] Dependencies should only be used on the web and are always ignored on native. Check DevTools to see the offending code.";
    const warn = console.warn.bind(console);

    console.warn = (...args) => {
        if (args.length === 1 && args[0] === dependencyWarning) {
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
