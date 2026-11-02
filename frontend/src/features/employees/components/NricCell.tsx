import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { can, useSessionUser } from "@/features/auth/api";
import { errorMessage } from "@/lib/api";
import { revealNric } from "../api";

// The API only sends NRIC/FIN masked (*****567D). Show asks for the full value,
// which is audited; it's kept only in this component, never in the query cache
export function NricCell({ employeeId, masked }: { employeeId: number; masked: string | null }) {
  const user = useSessionUser();
  const [full, setFull] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (!masked) return <>—</>;
  if (!can(user, "employees.read_sensitive")) return <span className="font-mono">{masked}</span>;

  async function toggle() {
    setError(null);
    if (full) return setFull(null);
    try {
      setFull((await revealNric(employeeId)).nricFin);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="font-mono">{full ?? masked}</span>
      <button
        type="button"
        onClick={toggle}
        title={full ? "Hide" : "Show the full NRIC/FIN (recorded in the audit log)"}
        aria-label={full ? "Hide NRIC/FIN" : "Show full NRIC/FIN"}
        className="text-muted-foreground hover:text-foreground"
      >
        {full ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
      </button>
      {error && <span className="text-xs text-destructive">{error}</span>}
    </span>
  );
}
