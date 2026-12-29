/* Reference-to-Construction entry point inside the Studio division.
 *
 * Renders the start card; once the engine is started (or already exists
 * for the project) it opens the full 11-step workflow shell in place,
 * with a "Back to project" affordance that returns to the card. */

import { useState } from "react";
import { R2cStartCard, R2cWorkflowShell } from "./RefToConstruction";

export function R2cStudioSection({ projectId, invalidate }: {
  projectId: number;
  invalidate: () => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div id="reference-to-construction" className="scroll-mt-3">
      {open ? (
        <R2cWorkflowShell projectId={projectId} onChanged={invalidate} onBack={() => setOpen(false)} />
      ) : (
        <R2cStartCard projectId={projectId} onOpen={() => setOpen(true)} />
      )}
    </div>
  );
}
