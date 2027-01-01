import { reconcileProject } from "@/app/actions";
import { reconciliationState } from "@/server/services/projects";
import { ActionForm } from "./form";
import { Notice } from "./ui";

/** Shown on every project page once its records differ from the ones last reconciled. */
export function StaleNotice({ projectId, returnTo = "", rerun = true }: { projectId: string; returnTo?: string; rerun?: boolean }) {
  if (!reconciliationState(projectId).stale) return null;
  return (
    <div className="no-print">
      <Notice tone="caution" title="The findings are out of date">
        <p>Records have changed since the last reconciliation. Findings cannot be decided, exported or counted in dashboard totals until you run it again.</p>
        {rerun && <ActionForm className="mt-3" action={reconcileProject} hidden={{ projectId, returnTo }} submit="Run reconciliation again" pendingLabel="Reconciling…" size="sm" />}
      </Notice>
    </div>
  );
}
