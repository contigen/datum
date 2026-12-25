"use client";

import * as React from "react";
import { useDatumStore } from "@/store/useDatumStore";
import { runDeterministicAudit } from "@/lib/geometry/engine";
import { PRESETS } from "@/lib/presets";
import { TooltipProvider } from "@/components/ui/tooltip";
import { TopBar } from "@/components/TopBar";
import { LeftToolRail } from "@/components/LeftToolRail";
import { BlueprintCanvas } from "@/components/BlueprintCanvas";
import { InspectorPanel } from "@/components/InspectorPanel";
import { OrdinanceCompilerModal } from "@/components/OrdinanceCompilerModal";
import { ScaleCalibratorModal } from "@/components/ScaleCalibratorModal";
import { AuditReportModal } from "@/components/AuditReportModal";

interface WorkstationClientProps {
  initialPreset?: string;
}

export function WorkstationClient({ initialPreset }: WorkstationClientProps) {
  const plan = useDatumStore((s) => s.plan);
  const rules = useDatumStore((s) => s.rules);
  const loadPreset = useDatumStore((s) => s.loadPreset);
  const setTool = useDatumStore((s) => s.setTool);
  const triggerFitView = useDatumStore((s) => s.triggerFitView);
  const setMeasurement = useDatumStore((s) => s.setMeasurement);

  const [compileOpen, setCompileOpen] = React.useState(false);
  const [importOpen, setImportOpen] = React.useState(false);
  const [exportOpen, setExportOpen] = React.useState(false);

  // Sync URL ?preset=... param on entry from landing page
  React.useEffect(() => {
    if (!initialPreset) return;
    if (PRESETS.some((p) => p.id === initialPreset)) {
      loadPreset(initialPreset);
    }
  }, [initialPreset, loadPreset]);

  const report = React.useMemo(
    () => runDeterministicAudit(plan, rules),
    [plan, rules]
  );

  // Global CAD Keyboard Shortcuts: V (Select), M (Measure), F (Fit), Cmd+Z / Cmd+Shift+Z (Undo/Redo), Esc
  React.useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (isInput) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) {
          useDatumStore.temporal.getState().redo();
        } else {
          useDatumStore.temporal.getState().undo();
        }
        return;
      }

      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const key = e.key.toLowerCase();
      if (key === "v") {
        setTool("select");
      } else if (key === "m") {
        setTool("measure");
        setMeasurement(null);
      } else if (key === "f") {
        triggerFitView();
      } else if (key === "escape") {
        setTool("select");
        setMeasurement(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setTool, triggerFitView, setMeasurement]);

  return (
    <TooltipProvider>
      <div
        id="datum-app-shell"
        className="no-print flex h-screen w-screen flex-col overflow-hidden bg-[#0A0B0E] text-[#F2F4F8]"
      >
        <TopBar
          report={report}
          onOpenCompileModal={() => setCompileOpen(true)}
          onOpenImportModal={() => setImportOpen(true)}
          onOpenExportModal={() => setExportOpen(true)}
        />

        <main className="flex min-h-0 flex-1 overflow-hidden">
          <LeftToolRail />
          <BlueprintCanvas report={report} />
          <InspectorPanel
            report={report}
            onOpenCompileModal={() => setCompileOpen(true)}
          />
        </main>

        <OrdinanceCompilerModal
          open={compileOpen}
          onOpenChange={setCompileOpen}
        />
        <ScaleCalibratorModal open={importOpen} onOpenChange={setImportOpen} />
        <AuditReportModal
          open={exportOpen}
          onOpenChange={setExportOpen}
          report={report}
        />
      </div>
    </TooltipProvider>
  );
}
