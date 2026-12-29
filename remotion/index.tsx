import { Composition, registerRoot } from "remotion";
import { GetawayWelcome, film } from "../components/welcome/film";
import { AuthSky } from "../components/auth-sky";
import "../app/getaway.css";

function WelcomeScene() {
  return (
    <div style={{ position: "absolute", inset: 0, isolation: "isolate" }}>
      <AuthSky />
      <GetawayWelcome />
    </div>
  );
}

function RemotionRoot() {
  return <Composition {...film} id="GetawayWelcome" component={WelcomeScene} />;
}
registerRoot(RemotionRoot);
