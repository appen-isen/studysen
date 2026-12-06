/** @type {import('@bacons/apple-targets/app.plugin').ConfigFunction} */
module.exports = (config) => ({
    // Extension App Intents : expose « prochain cours », « planning du jour »
    // et « mes notes » à Siri et à l'app Raccourcis, sans lancer l'app.
    type: "app-intent",
    name: "StudysenIntents",
    bundleIdentifier: ".siri",
    // iOS 17+ : App Shortcuts déclarés dans une extension App Intents
    deploymentTarget: "17.0",
    // Contrairement au widget, ce type de target ne reprend pas l'App Group
    // automatiquement : on le recopie depuis app.json.
    entitlements: {
        "com.apple.security.application-groups":
            config.ios.entitlements["com.apple.security.application-groups"]
    }
});
