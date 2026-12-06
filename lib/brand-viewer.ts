// ─────────────────────────────────────────────────────────────
// Who is reading a brand workspace.
//
// One line, but it has a job: every page that loads products must say
// who is asking, because in a managed workspace some cost lines belong
// to the agency rather than the brand. Writing `viewer(ctx)` at each
// call site keeps that visible, rather than letting a loader guess.
//
// See lib/cost-visibility.ts for what is withheld, and the Viewer type
// in lib/brand-catalog.ts for why it is a required argument.
// ─────────────────────────────────────────────────────────────

import type { Viewer } from "./brand-catalog";
import type { WorkspaceContext } from "./brand-data";

export function viewer(ctx: WorkspaceContext): Viewer {
  return { role: ctx.role, mode: ctx.workspace.mode };
}
