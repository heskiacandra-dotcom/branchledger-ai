"use client";

import { useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Loader2,
  Play,
  ShieldCheck,
} from "lucide-react";

interface SubTaskStep {
  step: number;
  title: string;
  toolName: string;
  status: "DONE" | "AWAITING_HITL";
  durationMs: number;
  summary: string;
}

interface ProposedAction {
  type: "RESTOCK_DRAFT" | "CLARIFICATION_ALERT";
  branchId: string;
  branchName: string;
  skuId?: string;
  skuName?: string;
  qty?: number;
  reason: string;
}

interface AgentPlanResult {
  engine: "gemini_function_calling" | "deterministic_planner";
  planTitle: string;
  instruction: string;
  steps: SubTaskStep[];
  proposedActions: ProposedAction[];
}

const PRESET_GOALS = [
  "Audit semua cabang, cek stok kritis terhadap Gudang Pusat, dan periksa selisih kas",
  "Cek rasio biaya operasional & omzet seluruh cabang 7 hari terakhir",
  "Pindai stok kritis Cabang Yogyakarta dan siapkan usulan restock",
];

export function AgentCommandPanel({
  onActionApproved,
}: {
  onActionApproved: () => void;
}) {
  const [instruction, setInstruction] = useState(PRESET_GOALS[0]);
  const [running, setRunning] = useState(false);
  const [approvingIdx, setApprovingIdx] = useState<number | null>(null);
  const [approvedIndices, setApprovedIndices] = useState<number[]>([]);
  const [result, setResult] = useState<AgentPlanResult | null>(null);
  const [error, setError] = useState("");
  const [feedback, setFeedback] = useState("");

  async function runGoal(goalText: string) {
    setInstruction(goalText);
    setRunning(true);
    setError("");
    setFeedback("");
    setApprovedIndices([]);
    try {
      const res = await fetch("/api/agent/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ instruction: goalText }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menjalankan agen.");
      setResult(json as AgentPlanResult);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setRunning(false);
    }
  }

  async function handleApproveProposedRestock(action: ProposedAction, idx: number) {
    if (!action.skuId || !action.qty) return;
    setApprovingIdx(idx);
    setError("");
    try {
      const res = await fetch("/api/agent/command", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          confirmRestock: {
            branchId: action.branchId,
            skuId: action.skuId,
            qty: action.qty,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyetujui aksi.");
      setApprovedIndices((prev) => [...prev, idx]);
      setFeedback(json.message);
      onActionApproved();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyetujui aksi.");
    } finally {
      setApprovingIdx(null);
    }
  }

  return (
    <section
      aria-labelledby="agent-planner-heading"
      className="rounded-[28px] bg-white p-6 shadow-[0_8px_28px_rgba(24,26,26,0.04)]"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#F3EFFF] text-[#7C3AED]">
            <Cpu className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <h2
              id="agent-planner-heading"
              className="text-base font-bold text-[#181A1A]"
            >
              Instruksi Otonom Agen (
              <em className="not-italic font-semibold text-[#7C3AED]">
                Reasoning &amp; Tool Calling
              </em>
              )
            </h2>
            <p className="text-xs text-[#5F666D]">
              Berikan tujuan tingkat tinggi; agen memecahnya menjadi{" "}
              <em>sub-tasks</em>, memanggil <em>tools</em> database, dan
              berhenti di gerbang <em>Human-in-the-Loop</em>.
            </p>
          </div>
        </div>

        {result && (
          <span className="rounded-xl bg-[#F4F5F8] px-3 py-1 font-mono text-[11px] font-semibold text-[#181A1A]">
            {result.engine === "gemini_function_calling"
              ? "Gemini Function Calling"
              : "Deterministic Planner"}
          </span>
        )}
      </div>

      {/* High-level Goal Form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          runGoal(instruction);
        }}
        className="mt-4 flex flex-col gap-2.5 sm:flex-row"
      >
        <label htmlFor="agent-goal-input" className="sr-only">
          Instruksi tingkat tinggi untuk agen AI
        </label>
        <input
          id="agent-goal-input"
          type="text"
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          placeholder="Contoh: Audit semua cabang hari ini dan siapkan draf restock..."
          className="min-h-[46px] flex-1 rounded-2xl border border-[#D8DCE3] bg-[#F7F8FA] px-4 text-sm text-[#181A1A]"
        />
        <button
          type="submit"
          disabled={running || !instruction.trim()}
          className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-2xl bg-[#181A1A] px-5 text-sm font-semibold text-white transition hover:bg-[#333] disabled:opacity-50"
        >
          {running ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Merencanakan...</span>
            </>
          ) : (
            <>
              <Play className="h-4 w-4 text-[#A1E688]" aria-hidden="true" />
              <span>Jalankan Agen</span>
            </>
          )}
        </button>
      </form>

      {/* Quick Goal Chips */}
      <div className="mt-3 flex flex-wrap gap-2">
        {PRESET_GOALS.map((preset, idx) => (
          <button
            key={idx}
            type="button"
            disabled={running}
            onClick={() => runGoal(preset)}
            className="min-h-[36px] rounded-xl bg-[#F4F5F8] px-3 text-left text-xs font-medium text-[#5F666D] transition hover:bg-[#E8EAEF] hover:text-[#181A1A]"
          >
            {preset}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-xs font-semibold text-[#BE123C]">
          {error}
        </p>
      )}
      {feedback && (
        <p role="status" className="mt-3 text-xs font-semibold text-[#15803D]">
          {feedback}
        </p>
      )}

      {/* Task Decomposition & HITL Approval Gate Output */}
      {result && (
        <div className="mt-5 grid gap-5 border-t border-[#ECEEF2] pt-5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h3 className="text-xs font-bold uppercase tracking-wide text-[#5F666D]">
              {result.planTitle}
            </h3>
            <ol className="mt-3 space-y-2.5">
              {result.steps.map((s) => (
                <li
                  key={s.step}
                  className="flex items-start gap-3 rounded-2xl bg-[#F7F8FA] p-3"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#181A1A] font-mono text-xs font-bold text-white">
                    {s.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-[#181A1A]">
                        {s.title}
                      </span>
                      <span
                        className={`rounded-lg px-2 py-0.5 text-[10px] font-bold ${
                          s.status === "AWAITING_HITL"
                            ? "bg-[#FFC46D] text-[#78350F]"
                            : "bg-[#A1E688] text-[#14532D]"
                        }`}
                      >
                        {s.status === "AWAITING_HITL" ? "GERBANG HITL" : "SELESAI"}
                      </span>
                    </div>
                    <code className="mt-0.5 block font-mono text-[11px] text-[#7C3AED]">
                      {s.toolName}
                    </code>
                    <p className="mt-1 text-xs text-[#5F666D]">{s.summary}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          <div className="rounded-2xl bg-[#F7F8FA] p-4 lg:col-span-5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#181A1A]" aria-hidden="true" />
              <h3 className="text-xs font-bold uppercase tracking-wide text-[#181A1A]">
                Gerbang Persetujuan Pemilik (HITL)
              </h3>
            </div>
            {result.proposedActions.length === 0 ? (
              <p className="mt-2 text-xs text-[#5F666D]">
                Tidak ada aksi perubahan data yang perlu diotorisasi saat ini.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {result.proposedActions.map((act, idx) => {
                  const isApproved = approvedIndices.includes(idx);
                  return (
                    <div
                      key={idx}
                      className="rounded-xl bg-white p-3 text-xs shadow-xs"
                    >
                      <div className="font-bold text-[#181A1A]">
                        {act.type === "RESTOCK_DRAFT"
                          ? `Usulan Restock: ${act.skuName} (${act.qty} unit) ke ${act.branchName}`
                          : `Peringatan Selisih: ${act.branchName}`}
                      </div>
                      <p className="mt-1 text-[11px] text-[#5F666D]">
                        {act.reason}
                      </p>
                      {act.type === "RESTOCK_DRAFT" && (
                        <button
                          type="button"
                          disabled={isApproved || approvingIdx === idx}
                          onClick={() => handleApproveProposedRestock(act, idx)}
                          className="mt-2.5 inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-[#181A1A] px-3 text-[11px] font-semibold text-white hover:bg-[#333] disabled:opacity-60"
                        >
                          {isApproved ? (
                            <>
                              <CheckCircle2
                                className="h-3.5 w-3.5 text-[#A1E688]"
                                aria-hidden="true"
                              />
                              <span>Draf Disetujui</span>
                            </>
                          ) : approvingIdx === idx ? (
                            <>
                              <Loader2
                                className="h-3.5 w-3.5 animate-spin"
                                aria-hidden="true"
                              />
                              <span>Memproses...</span>
                            </>
                          ) : (
                            <span>Setujui Buat Draf Restock</span>
                          )}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
