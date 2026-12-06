"use client";

import { useState, useRef, useEffect, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Mic, MicOff, Sparkles, Check, X, AlertTriangle, ChevronDown, Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PRODUCT_STAGES } from "@/lib/stages";
import {
  ACTION_SPECS, formatFieldValue,
  type DumpAction, type ApplyResult,
} from "@/lib/dump";
import { proposeFromDump, applyDumpActions } from "@/app/(app)/dashboard/dump-actions";

// ─────────────────────────────────────────────────────────────
// Say it once, approve the list.
//
// Three states and no more: write or speak, read what it understood,
// apply what you ticked. Nothing is written until the last step, and the
// list in between is fully editable — the model's reading of "the hoodie
// quote came back at twenty-seven forty" is a suggestion, not an
// instruction.
//
// Dictation uses the browser's own speech recognition. It costs nothing,
// needs no key, and never sends audio anywhere we control; where the
// browser does not have it, the microphone is simply not offered.
// ─────────────────────────────────────────────────────────────

type SpeechCtor = new () => {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
};

function speechCtor(): SpeechCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null) as SpeechCtor | null;
}

export function DumpPanel({ autoListen = false }: { autoListen?: boolean } = {}) {
  const router = useRouter();
  const [, startTransition] = useTransition();

  const [text, setText] = useState("");
  const [actions, setActions] = useState<DumpAction[] | null>(null);
  const [unmatched, setUnmatched] = useState<string[]>([]);
  const [results, setResults] = useState<ApplyResult[] | null>(null);
  const [thinking, setThinking] = useState(false);
  const [applying, setApplying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const [listening, setListening] = useState(false);
  const recogRef = useRef<InstanceType<SpeechCtor> | null>(null);
  const [canSpeak, setCanSpeak] = useState(false);
  useEffect(() => { setCanSpeak(speechCtor() != null); }, []);

  // Opened from the bar's mic: start listening straight away. Guarded by
  // a ref so a re-render cannot start a second recogniser.
  const autoStarted = useRef(false);
  useEffect(() => {
    if (!autoListen || autoStarted.current || !canSpeak) return;
    autoStarted.current = true;
    toggleMic();
    // toggleMic is stable for this purpose; re-running on its identity
    // would restart dictation on every keystroke.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoListen, canSpeak]);

  function toggleMic() {
    if (listening) { recogRef.current?.stop(); return; }
    const Ctor = speechCtor();
    if (!Ctor) return;
    const r = new Ctor();
    r.continuous = true;
    r.interimResults = false;
    r.lang = "en-GB";
    r.onresult = (e) => {
      let heard = "";
      for (let i = 0; i < e.results.length; i++) {
        const alt = e.results[i][0];
        if (e.results[i].isFinal && alt) heard += alt.transcript;
      }
      if (heard) setText((prev) => (prev ? `${prev.trimEnd()} ${heard.trim()}` : heard.trim()));
    };
    r.onerror = (e) => {
      setError(e.error === "not-allowed"
        ? "The microphone is blocked for this site in your browser."
        : "Dictation stopped.");
      setListening(false);
    };
    r.onend = () => setListening(false);
    recogRef.current = r;
    setError(null);
    setListening(true);
    r.start();
  }

  async function propose() {
    if (!text.trim() || thinking) return;
    if (listening) recogRef.current?.stop();
    setThinking(true);
    setError(null);
    setResults(null);
    const res = await proposeFromDump(text);
    setThinking(false);
    if (res.error) { setError(res.error); return; }
    setActions(res.actions);
    setUnmatched(res.unmatched);
    if (res.actions.length === 0) {
      setError("Nothing in that mapped to a change. Try naming the style.");
    }
  }

  function patch(id: string, change: Partial<DumpAction>) {
    setActions((prev) => prev?.map((a) => (a.id === id ? { ...a, ...change } : a)) ?? prev);
  }

  function patchField(id: string, key: string, value: string) {
    setActions((prev) => prev?.map((a) =>
      a.id === id ? { ...a, fields: { ...a.fields, [key]: value } } : a) ?? prev);
  }

  async function apply() {
    if (!actions) return;
    setApplying(true);
    setError(null);
    const res = await applyDumpActions(actions);
    setApplying(false);
    if (res.error) { setError(res.error); return; }
    setResults(res.results);
    const failed = res.results.filter((r) => !r.ok);
    if (failed.length === 0) {
      setActions(null);
      setText("");
      setUnmatched([]);
    } else {
      // Keep the ones that did not land so they can be fixed and retried.
      const bad = new Set(failed.map((f) => f.id));
      setActions((prev) => prev?.filter((a) => bad.has(a.id)) ?? prev);
    }
    startTransition(() => router.refresh());
  }

  const ticked = actions?.filter((a) => a.include).length ?? 0;

  return (
    <section className="rounded-xl border border-[var(--sa-border)] bg-[var(--sa-window)]">
      <div className="flex items-center gap-2 border-b border-[var(--sa-border)] px-4 py-3">
        <Sparkles size={14} className="shrink-0 text-[var(--sa-text-tertiary)]" />
        <h2 className="min-w-0 flex-1 text-[13px] font-semibold text-[var(--sa-text-primary)]">
          Dump it here
        </h2>
        <span className="hidden shrink-0 text-[11px] text-[var(--sa-text-tertiary)] sm:inline">
          Nothing changes until you say so
        </span>
      </div>

      <div className="px-4 py-3.5">
        {/* ── Write or speak ── */}
        <div className="flex flex-col gap-2">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            rows={4}
            placeholder="Just came off a call with Heixiang. The zip hoodie quote came back at $27.40, samples are now expected 12 Dec, and the bootleg leggings are in sampling. Chase the Wakansu balance invoice."
            className="w-full resize-y rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2.5 text-[13px] leading-relaxed text-[var(--sa-text-primary)] outline-none placeholder:text-[var(--sa-text-tertiary)] focus:border-[var(--sa-accent)]"
          />
          <div className="flex flex-wrap items-center gap-2">
            {canSpeak && (
              <button
                onClick={toggleMic}
                title={listening ? "Stop dictating" : "Dictate instead of typing"}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors",
                  listening
                    ? "border-[var(--sa-warning)]/40 bg-[var(--sa-warning-bg)] text-[var(--sa-warning)]"
                    : "border-[var(--sa-border)] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]",
                )}
              >
                {listening ? <MicOff size={12} /> : <Mic size={12} />}
                {listening ? "Listening — tap to stop" : "Speak"}
              </button>
            )}
            <button
              onClick={propose}
              disabled={!text.trim() || thinking}
              className="flex items-center gap-1.5 rounded-lg bg-[var(--sa-accent)] px-3.5 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
            >
              {thinking ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />}
              {thinking ? "Reading it…" : "What would this change?"}
            </button>
            {text && !thinking && (
              <button
                onClick={() => { setText(""); setActions(null); setResults(null); setError(null); }}
                className="text-[12px] text-[var(--sa-text-tertiary)] hover:text-[var(--sa-text-secondary)]"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {error && <p className="mt-2.5 text-[12px] text-[var(--sa-warning)]">{error}</p>}

        {/* ── What it understood ── */}
        {actions && actions.length > 0 && (
          <div className="mt-4">
            <p className="mb-2 text-[12px] text-[var(--sa-text-secondary)]">
              These are the things about to change. Untick anything you do not want, and edit anything that is not quite right.
            </p>

            <div className="flex flex-col gap-1.5">
              {actions.map((a) => {
                const spec = ACTION_SPECS[a.type];
                const expanded = open === a.id;
                return (
                  <div
                    key={a.id}
                    className={cn(
                      "rounded-lg border transition-colors",
                      a.include ? "border-[var(--sa-border)] bg-[var(--sa-bg)]" : "border-dashed border-[var(--sa-border)] opacity-55",
                    )}
                  >
                    <div className="flex items-start gap-2.5 px-3 py-2.5">
                      <input
                        type="checkbox"
                        checked={a.include}
                        onChange={(e) => patch(a.id, { include: e.target.checked })}
                        style={{ accentColor: "var(--sa-accent)", width: 14, height: 14, marginTop: 2, flexShrink: 0 }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] font-medium text-[var(--sa-text-primary)]">{a.summary}</p>
                        <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-[var(--sa-text-tertiary)]">
                          <span className="rounded bg-[var(--sa-hover)] px-1.5 py-0.5">{spec.label}</span>
                          {a.targetLabel && <span className="truncate">{a.targetLabel}</span>}
                        </p>
                        {a.warning && (
                          <p className="mt-1 flex items-start gap-1 text-[11px] text-[var(--sa-warning)]">
                            <AlertTriangle size={11} className="mt-0.5 shrink-0" /> {a.warning}
                          </p>
                        )}
                        {!expanded && (
                          <p className="mt-1 text-[11.5px] text-[var(--sa-text-secondary)]">
                            {spec.fields
                              .filter((f) => f.key in a.fields)
                              .map((f) => `${f.label}: ${formatFieldValue(f.kind, a.fields[f.key])}`)
                              .join(" · ")}
                          </p>
                        )}
                      </div>
                      <button
                        onClick={() => setOpen(expanded ? null : a.id)}
                        title="Edit this one"
                        className="shrink-0 rounded p-1 text-[var(--sa-text-tertiary)] hover:bg-[var(--sa-hover)]"
                      >
                        <ChevronDown size={14} className={cn("transition-transform", expanded && "rotate-180")} />
                      </button>
                    </div>

                    {expanded && (
                      <div className="grid gap-2.5 border-t border-[var(--sa-border)] px-3 py-3 sm:grid-cols-2">
                        {spec.fields
                          .filter((f) => f.key in a.fields)
                          .map((f) => (
                            <label key={f.key} className="flex min-w-0 flex-col gap-1">
                              <span className="text-[10px] uppercase tracking-wide text-[var(--sa-text-tertiary)]">{f.label}</span>
                              {f.kind === "stage" ? (
                                <select
                                  value={String(a.fields[f.key] ?? "")}
                                  onChange={(e) => patchField(a.id, f.key, e.target.value)}
                                  className="rounded border border-[var(--sa-border)] bg-[var(--sa-window)] px-2 py-1.5 text-[12px] text-[var(--sa-text-primary)] outline-none"
                                >
                                  {PRODUCT_STAGES.map((s) => (
                                    <option key={s.id} value={s.id}>{s.label}</option>
                                  ))}
                                </select>
                              ) : f.kind === "textarea" ? (
                                <textarea
                                  rows={3}
                                  value={String(a.fields[f.key] ?? "")}
                                  onChange={(e) => patchField(a.id, f.key, e.target.value)}
                                  className="resize-y rounded border border-[var(--sa-border)] bg-[var(--sa-window)] px-2 py-1.5 text-[12px] text-[var(--sa-text-primary)] outline-none"
                                />
                              ) : (
                                <input
                                  type={f.kind === "date" ? "date" : f.kind === "money" || f.kind === "number" ? "number" : "text"}
                                  step={f.kind === "money" ? "0.01" : undefined}
                                  value={String(a.fields[f.key] ?? "")}
                                  onChange={(e) => patchField(a.id, f.key, e.target.value)}
                                  className="rounded border border-[var(--sa-border)] bg-[var(--sa-window)] px-2 py-1.5 text-[12px] font-mono text-[var(--sa-text-primary)] outline-none"
                                />
                              )}
                            </label>
                          ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {unmatched.length > 0 && (
              <div className="mt-2.5 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--sa-text-tertiary)]">
                  Left alone
                </p>
                {unmatched.map((u, i) => (
                  <p key={i} className="mt-0.5 text-[11.5px] text-[var(--sa-text-secondary)]">&ldquo;{u}&rdquo;</p>
                ))}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center gap-2">
              <button
                onClick={apply}
                disabled={applying || ticked === 0}
                className="flex items-center gap-1.5 rounded-lg bg-[var(--sa-accent)] px-4 py-1.5 text-[12px] font-medium text-white transition-opacity hover:opacity-90 disabled:opacity-50"
              >
                {applying ? <Loader2 size={12} className="animate-spin" /> : <Check size={12} />}
                {applying ? "Applying…" : `Make ${ticked} change${ticked === 1 ? "" : "s"}`}
              </button>
              <button
                onClick={() => { setActions(null); setUnmatched([]); }}
                className="flex items-center gap-1 rounded-lg border border-[var(--sa-border)] px-3 py-1.5 text-[12px] text-[var(--sa-text-secondary)] hover:bg-[var(--sa-hover)]"
              >
                <X size={12} /> Discard
              </button>
            </div>
          </div>
        )}

        {/* ── What happened ── */}
        {results && results.length > 0 && (
          <div className="mt-3 rounded-lg border border-[var(--sa-border)] bg-[var(--sa-bg)] px-3 py-2.5">
            {results.map((r) => (
              <p key={r.id} className={cn(
                "flex items-start gap-1.5 text-[11.5px]",
                r.ok ? "text-[var(--sa-text-secondary)]" : "text-[var(--sa-warning)]",
              )}>
                {r.ok ? <Check size={11} className="mt-0.5 shrink-0 text-[var(--sa-success)]" /> : <X size={11} className="mt-0.5 shrink-0" />}
                {r.message}
              </p>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
