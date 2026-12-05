import { Redirect } from "expo-router";
import { getStartupRoute } from "@/services/startup";

export default function App() {
    // Premier écran choisi pendant le splash (accueil si identifiants enregistrés, sinon connexion)
    return <Redirect href={getStartupRoute()} />;
}
