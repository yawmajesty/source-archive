// ─────────────────────────────────────────────────────────────
// Screenshots attached to tech pack feedback.
//
// Telling a studio "the pocket placement is wrong" is a paragraph. Showing
// them is a screenshot with a circle on it, and the conversation that used
// to happen over email now happens on the job thread — so the thread has
// to carry pictures.
//
// techpack_job_notes has no column for them, and adding one is a migration
// the agency has to run by hand. There are already three waiting, so the
// urls ride in the note body instead, under a marker line that is stripped
// before the body is ever shown. One encoder, one decoder, both here.
//
// This is a deliberate trade, not an accident: a column is tidier and this
// works today. Moving to a column later is a migration plus a backfill
// that reads these same markers, and nothing else changes — every caller
// already goes through decodeNote.
//
// Pure helpers. No "use server" here.
// ─────────────────────────────────────────────────────────────

/** Chosen to be something nobody types by hand. */
const MARKER = "\n\n<<<sa-images>>>\n";

export interface DecodedNote {
  /** What the person actually wrote. */
  body: string;
  /** Image urls attached to it, in the order they were added. */
  images: string[];
}

export function encodeNote(body: string, images: string[]): string {
  const clean = images.map((u) => u.trim()).filter(Boolean);
  const text = body.trim();
  if (clean.length === 0) return text;
  return `${text}${MARKER}${clean.join("\n")}`;
}

export function decodeNote(raw: string | null | undefined): DecodedNote {
  const text = raw ?? "";
  const at = text.indexOf(MARKER);
  if (at === -1) return { body: text, images: [] };
  return {
    body: text.slice(0, at).trimEnd(),
    images: text
      .slice(at + MARKER.length)
      .split("\n")
      .map((u) => u.trim())
      .filter(Boolean),
  };
}

/** A note with nothing written on it but a picture is still a note. */
export function noteIsEmpty(body: string, images: string[]): boolean {
  return body.trim().length === 0 && images.length === 0;
}

export const MAX_NOTE_IMAGES = 6;
export const TECHPACK_FEEDBACK_BUCKET = "techpack-feedback";

/** What the picker accepts. HEIC comes off an iPhone by default. */
export const FEEDBACK_IMAGE_ACCEPT = "image/png,image/jpeg,image/webp,image/gif,.heic,.heif";

/**
 * Where a screenshot lives: under its job, so deleting a job's files
 * later is one prefix rather than a search.
 */
export function feedbackImageKey(jobId: string, fileName: string): string {
  const safe = fileName.replace(/[^\w.\-]+/g, "_").slice(-80);
  return `${jobId}/${Date.now()}-${safe}`;
}
