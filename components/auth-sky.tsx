import { CloudShader } from "@/components/ui/cloud-shader";

export function AuthSky() {
  return (
    <div className="getaway-sky" aria-hidden="true">
      <CloudShader pixelBudget={96_000} speed={0.42} count={6} skyTopColor="#327fae"
        skyBottomColor="#a6d7ed" cloudColor="#fff6ee" />
    </div>
  );
}
