import { AppShell } from "../app-shell";
import { UyapIsleriContent } from "./uyap-isleri-content";

export default function UyapIsleriPage() {
  return (
    <AppShell activeRoute="/uyap-isleri">
      <UyapIsleriContent />
    </AppShell>
  );
}
