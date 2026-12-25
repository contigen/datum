"use client";

import * as React from "react";
import {
  CheckCircle2,
  ChevronRight,
  DraftingCompass,
  FileCode2,
  Loader2,
  Trash2,
  Wrench,
} from "lucide-react";
import { useDatumStore } from "@/store/useDatumStore";
import type { AuditReport, RemediationOption, Violation } from "@/lib/types";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { ScrollArea } from "@/components/ui/scroll-area";
import { CopilotDrawer } from "./CopilotDrawer";

interface InspectorPanelProps {
  report: AuditReport;
  onOpenCompileModal: () => void;
}

export function InspectorPanel({
  report,
  onOpenCompileModal,
}: InspectorPanelProps) {
  const plan = useDatumStore((s) => s.plan);
  const rules = useDatumStore((s) => s.rules);
  const activeTab = useDatumStore((s) => s.activeInspectorTab);
  const setActiveTab = useDatumStore((s) => s.setActiveInspectorTab);
  const selectedViolationId = useDatumStore((s) => s.selectedViolationId);
  const selectViolation = useDatumStore((s) => s.selectViolation);
  const applyPatch = useDatumStore((s) => s.applyPatch);
  const toggleRule = useDatumStore((s) => s.toggleRule);
  const removeRule = useDatumStore((s) => s.removeRule);
  const setDemoModeNotice = useDatumStore((s) => s.setDemoModeNotice);

  const [remediations, setRemediations] = React.useState<
    Record<string, RemediationOption[]>
  >({});
  const [loadingFixId, setLoadingFixId] = React.useState<string | null>(null);

  const requestRemediation = async (violation: Violation) => {
    setLoadingFixId(violation.id);
    try {
      const res = await fetch("/api/remediate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan, violation }),
      });
      if (!res.ok) throw new Error("Remediation request failed");
      const data = (await res.json()) as {
        options: RemediationOption[];
        demoMode?: boolean;
      };
      if (data.demoMode) setDemoModeNotice(true);
      setRemediations((prev) => ({
        ...prev,
        [violation.id]: data.options ?? [],
      }));
    } catch (err) {
      console.error(err);
    } finally {
      setLoadingFixId(null);
    }
  };

  const renderViolationRow = (v: Violation, index: number) => {
    const isSelected = selectedViolationId === v.id;
    const isCritical = v.severity === "critical";
    const options = remediations[v.id];
    const isLoading = loadingFixId === v.id;

    return (
      <div
        key={v.id}
        className={`border-b border-white/[0.06] transition-colors ${
          isSelected ? "bg-white/[0.04]" : "hover:bg-white/[0.02]"
        }`}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={() => selectViolation(v.id, v.focusPoint)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              selectViolation(v.id, v.focusPoint);
            }
          }}
          className="flex cursor-pointer flex-col gap-1.5 px-4 py-3.5"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span
                className={`flex size-4 shrink-0 items-center justify-center rounded-full font-mono text-[9.5px] font-bold text-white ${
                  isCritical ? "bg-rose-500" : "bg-amber-500"
                }`}
              >
                {index + 1}
              </span>
              <span className="font-mono text-[10.5px] font-medium text-[#8B93A3]">
                {v.code}
              </span>
            </div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] tabular-nums">
              <span className={isCritical ? "text-rose-400" : "text-amber-300"}>
                {v.unit === "bool"
                  ? "Missing"
                  : `${v.measuredValue}${v.unit === "in" ? '"' : ` ${v.unit}`}`}
              </span>
              <span className="text-[#525B6B]">→</span>
              <span className="text-[#8B93A3]">
                {v.unit === "bool"
                  ? "Required"
                  : `${v.requiredValue}${v.unit === "in" ? '"' : ` ${v.unit}`}`}
              </span>
              <ChevronRight
                className={`ml-0.5 size-3.5 text-[#5B6475] transition-transform ${
                  isSelected ? "rotate-90 text-white" : ""
                }`}
              />
            </div>
          </div>

          <div className="min-w-0 text-[12.5px] font-medium break-words text-[#F2F4F8]">
            {v.title}
          </div>

          <p className="min-w-0 text-[11.5px] leading-relaxed break-words text-[#7E8798]">
            {v.message}
          </p>

          <div
            className="mt-1.5 flex items-center gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <Button
              size="sm"
              variant="outline"
              onClick={() => void requestRemediation(v)}
              disabled={isLoading}
              className="h-7 px-2.5 text-[11px]"
            >
              {isLoading ? (
                <>
                  <Loader2 className="size-3 animate-spin" />
                  Solving…
                </>
              ) : (
                <>
                  <DraftingCompass className="size-3 text-[#9AA3B2]" />
                  {options ? "Recalculate Fixes" : "Suggest Fixes"}
                </>
              )}
            </Button>

            {v.suggestedPatch && !options && (
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px] text-[#A8B0BE] hover:text-white"
                onClick={() => applyPatch(v.suggestedPatch!)}
              >
                <Wrench className="size-3" />
                Quick Fix
              </Button>
            )}
          </div>
        </div>

        {/* Ranked AI Remediation Options */}
        {options && options.length > 0 && (
          <div className="mx-4 mb-3.5 flex flex-col divide-y divide-white/[0.06] overflow-hidden rounded-lg border border-white/[0.08] bg-[#0C0D10]">
            {options.map((opt, idx) => (
              <div key={opt.id} className="p-3">
                <div className="flex items-start justify-between gap-2">
                  <span className="min-w-0 flex-1 text-[11.5px] font-medium leading-snug text-white">
                    {idx + 1}. {opt.title}
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-[#8B93A3]">
                    {opt.estimatedCost}
                  </span>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-[#7A8394]">
                  {opt.rationale}
                </p>
                <div className="mt-2.5 flex items-center justify-between gap-2">
                  <span className="min-w-0 flex-1 truncate font-mono text-[10px] text-[#636C7D]">
                    {opt.impactSummary}
                  </span>
                  <Button
                    size="sm"
                    variant="default"
                    className="h-6 shrink-0 px-2.5 text-[11px]"
                    onClick={() => applyPatch(opt.autoApplyPatch)}
                  >
                    Apply Fix
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <aside className="no-print flex h-full w-[368px] shrink-0 flex-col border-l border-white/[0.07] bg-[#111318]">
      <Tabs
        value={activeTab}
        onValueChange={(v) =>
          setActiveTab(v as "violations" | "rules" | "copilot")
        }
        className="flex h-full flex-col overflow-hidden"
      >
        <TabsList>
          <TabsTrigger value="violations">
            <span>Violations</span>
            <span
              className={`font-mono text-[10.5px] tabular-nums ${
                report.violations.length === 0
                  ? "text-emerald-400"
                  : "text-rose-400"
              }`}
            >
              {report.violations.length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="rules">
            <span>Rules</span>
            <span className="font-mono text-[10.5px] tabular-nums text-[#636C7D]">
              {rules.filter((r) => r.enabled ?? true).length}
            </span>
          </TabsTrigger>
          <TabsTrigger value="copilot">
            <span>Copilot</span>
          </TabsTrigger>
        </TabsList>

        {/* VIOLATIONS TAB */}
        <TabsContent
          value="violations"
          className="flex h-full flex-col overflow-hidden"
        >
          {/* Minimalist Audit Summary Strip */}
          <div className="grid grid-cols-3 border-b border-white/[0.07] bg-[#0E1015]">
            <div className="flex flex-col border-r border-white/[0.06] px-4 py-2.5">
              <span className="text-[10px] font-medium text-[#6D7687]">
                Critical
              </span>
              <span
                className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                  report.criticalCount > 0 ? "text-rose-400" : "text-emerald-400"
                }`}
              >
                {report.criticalCount}
              </span>
            </div>
            <div className="flex flex-col border-r border-white/[0.06] px-4 py-2.5">
              <span className="text-[10px] font-medium text-[#6D7687]">
                Checks Passed
              </span>
              <span className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-white">
                {report.passedChecks}
                <span className="text-[#5B6475]">/{report.totalChecks}</span>
              </span>
            </div>
            <div className="flex flex-col px-4 py-2.5">
              <span className="text-[10px] font-medium text-[#6D7687]">
                Solve Time
              </span>
              <span
                suppressHydrationWarning
                className="mt-0.5 font-mono text-sm font-semibold tabular-nums text-[#D7DCE5]"
              >
                {report.computeTimeMs.toFixed(1)}ms
              </span>
            </div>
          </div>

          <ScrollArea className="flex-1">
            {report.violations.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <div className="mb-3 flex size-10 items-center justify-center rounded-full bg-emerald-500/12 text-emerald-400">
                  <CheckCircle2 className="size-5" />
                </div>
                <div className="text-sm font-medium text-white">
                  100% Code Compliant
                </div>
                <p className="mt-1.5 max-w-[240px] text-xs leading-relaxed text-[#7A8394]">
                  All {report.totalChecks} deterministic geometric checks passed
                  for {plan.name}. Ready for permit audit export.
                </p>
              </div>
            ) : (
              <div className="flex flex-col">
                {report.violations.map((v, i) => renderViolationRow(v, i))}
              </div>
            )}
          </ScrollArea>
        </TabsContent>

        {/* RULES TAB */}
        <TabsContent
          value="rules"
          className="flex h-full flex-col overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-white/[0.07] bg-[#0E1015] px-4 py-2.5">
            <span className="text-[11.5px] text-[#7A8394]">
              Occupancy:{" "}
              <span className="capitalize text-[#E4E8F0]">{plan.occupancy}</span>
            </span>
            <Button
              size="sm"
              variant="outline"
              onClick={onOpenCompileModal}
              className="h-7 px-2.5 text-[11px]"
            >
              <FileCode2 className="size-3 text-[#8B93A3]" />
              Compile Ordinance
            </Button>
          </div>

          <ScrollArea className="flex-1">
            <div className="divide-y divide-white/[0.06]">
              {rules.map((rule) => {
                const isAi = rule.source === "ai_compiled";
                const isEnabled = rule.enabled ?? true;
                return (
                  <div
                    key={rule.id}
                    className={`px-4 py-3.5 transition-opacity ${
                      !isEnabled ? "opacity-45" : ""
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10.5px] font-medium text-[#8B93A3]">
                          {rule.code}
                        </span>
                        {isAi && (
                          <span className="rounded bg-sky-500/12 px-1.5 py-0.5 font-mono text-[9.5px] font-medium text-sky-300">
                            AI-COMPILED
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {isAi && (
                          <button
                            onClick={() => removeRule(rule.id)}
                            className="rounded p-1 text-[#6D7687] hover:bg-white/[0.06] hover:text-rose-400 cursor-pointer"
                            aria-label={`Remove ${rule.title}`}
                          >
                            <Trash2 className="size-3" />
                          </button>
                        )}
                        <Switch
                          checked={isEnabled}
                          onCheckedChange={() => toggleRule(rule.id)}
                        />
                      </div>
                    </div>

                    <div className="mt-1 flex items-baseline justify-between gap-2">
                      <span className="text-[12.5px] font-medium text-[#F2F4F8]">
                        {rule.title}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-[#8B93A3]">
                        {rule.category === "room_area"
                          ? `${rule.thresholdInches} SF`
                          : rule.thresholdInches === 0
                          ? "90° arc"
                          : rule.thresholdInches === 1
                          ? "Required"
                          : `${rule.thresholdInches}"`}
                      </span>
                    </div>
                    <p className="mt-1 text-[11.5px] leading-relaxed text-[#727B8C]">
                      {rule.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        </TabsContent>

        {/* COPILOT TAB — forceMount keeps conversation & tool state alive across tab switches */}
        <TabsContent
          value="copilot"
          forceMount
          className="flex h-full flex-col overflow-hidden data-[state=inactive]:hidden"
        >
          <CopilotDrawer />
        </TabsContent>
      </Tabs>
    </aside>
  );
}
