"use client";

import * as React from "react";
import Link from "next/link";
import { useStore } from "zustand";
import {
  FileCode2,
  FileOutput,
  ImageUp,
  Redo2,
  Undo2,
} from "lucide-react";
import { useDatumStore } from "@/store/useDatumStore";
import { PRESETS } from "@/lib/presets";
import type { AuditReport } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface TopBarProps {
  report: AuditReport;
  onOpenCompileModal: () => void;
  onOpenImportModal: () => void;
  onOpenExportModal: () => void;
}

export function TopBar({
  report,
  onOpenCompileModal,
  onOpenImportModal,
  onOpenExportModal,
}: TopBarProps) {
  const plan = useDatumStore((s) => s.plan);
  const activePresetId = useDatumStore((s) => s.activePresetId);
  const loadPreset = useDatumStore((s) => s.loadPreset);
  const demoModeNotice = useDatumStore((s) => s.demoModeNotice);

  const pastLength = useStore(
    useDatumStore.temporal,
    (s) => s.pastStates.length
  );
  const futureLength = useStore(
    useDatumStore.temporal,
    (s) => s.futureStates.length
  );

  const handleUndo = () => useDatumStore.temporal.getState().undo();
  const handleRedo = () => useDatumStore.temporal.getState().redo();

  const isCompliant = report.violations.length === 0;
  const isCustomPlan = !PRESETS.some((p) => p.id === activePresetId);

  return (
    <header className="no-print flex h-12 w-full shrink-0 items-center justify-between border-b border-white/[0.07] bg-[#111318] px-3.5 select-none">
      {/* Left: Brand + File/Preset Breadcrumb + Live Status */}
      <div className="flex items-center gap-2.5">
        <Link
          href="/"
          className="flex items-center gap-2 rounded-[5px] py-0.5 pr-1 transition-opacity hover:opacity-85"
          title="Back to Datum overview"
        >
          <div className="flex size-6 items-center justify-center rounded-[5px] bg-white/[0.07] text-white">
            <svg
              viewBox="0 0 20 20"
              className="size-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <rect x="3.5" y="3.5" width="13" height="13" rx="1.5" />
              <path d="M10 1.5v3M10 15.5v3M1.5 10h3M15.5 10h3" />
              <circle cx="10" cy="10" r="1.5" fill="currentColor" stroke="none" />
            </svg>
          </div>
          <span className="text-[13px] font-semibold tracking-tight text-white">
            Datum
          </span>
        </Link>

        <span className="text-sm text-white/15">/</span>

        <Select
          value={isCustomPlan ? "__custom__" : activePresetId}
          onValueChange={(val) => {
            if (val !== "__custom__") loadPreset(val);
          }}
        >
          <SelectTrigger
            className="h-7 min-w-[152px] border-transparent bg-transparent px-2 text-xs font-medium text-[#E4E8F0] hover:border-white/[0.08] hover:bg-white/[0.04]"
            aria-label="Select blueprint preset"
          >
            <SelectValue placeholder="Select Floor Plan" />
          </SelectTrigger>
          <SelectContent>
            {isCustomPlan && (
              <SelectItem value="__custom__">{plan.name} (Imported)</SelectItem>
            )}
            {PRESETS.map((preset) => (
              <SelectItem key={preset.id} value={preset.id}>
                <div className="flex items-center justify-between gap-3">
                  <span>{preset.name}</span>
                  <span className="font-mono text-[10px] uppercase text-[#6D7687]">
                    {preset.occupancy === "residential" ? "RES" : "COM"}
                  </span>
                </div>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <div className="h-3.5 w-px bg-white/[0.08]" />

        {/* Restrained Live Compliance Readout */}
        <div className="flex items-center gap-2 px-1">
          <span
            className={`size-2 rounded-full ${
              isCompliant
                ? "bg-emerald-400"
                : report.criticalCount > 0
                ? "bg-rose-500"
                : "bg-amber-400"
            }`}
          />
          <span className="font-mono text-xs font-semibold tabular-nums text-white">
            {report.score}%
          </span>
          <span className="text-xs text-[#8B93A3]">
            {isCompliant
              ? "Permit ready"
              : report.criticalCount > 0
              ? `${report.criticalCount} critical`
              : `${report.warningCount} warning${report.warningCount === 1 ? "" : "s"}`}
          </span>
          <span
            suppressHydrationWarning
            className="hidden font-mono text-[10.5px] text-[#5B6475] xl:inline"
          >
            · {report.computeTimeMs.toFixed(1)}ms
          </span>
          {demoModeNotice && (
            <span className="hidden rounded bg-white/[0.05] px-1.5 py-0.5 font-mono text-[9.5px] text-[#7A8394] lg:inline">
              Demo AI
            </span>
          )}
        </div>
      </div>

      {/* Right: Undo/Redo + Quiet Secondary Actions + Single High-Contrast Primary CTA */}
      <div className="flex items-center gap-1.5">
        <div className="flex items-center gap-0.5">
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleUndo}
                disabled={pastLength === 0}
                aria-label="Undo"
              >
                <Undo2 className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Undo (⌘Z)</TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={handleRedo}
                disabled={futureLength === 0}
                aria-label="Redo"
              >
                <Redo2 className="size-3.5" />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Redo (⌘⇧Z)</TooltipContent>
          </Tooltip>
        </div>

        <div className="mx-1 h-4 w-px bg-white/[0.08]" />

        <Button variant="ghost" size="sm" onClick={onOpenCompileModal}>
          <FileCode2 className="size-3.5 text-[#8B93A3]" />
          <span>+ Compile Code</span>
        </Button>

        <Button variant="ghost" size="sm" onClick={onOpenImportModal}>
          <ImageUp className="size-3.5 text-[#8B93A3]" />
          <span className="hidden sm:inline">Import Plan</span>
        </Button>

        <Button variant="default" size="sm" onClick={onOpenExportModal} className="ml-1">
          <FileOutput className="size-3.5" />
          <span>Export Audit</span>
        </Button>
      </div>
    </header>
  );
}
