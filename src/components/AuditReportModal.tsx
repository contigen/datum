"use client";

import * as React from "react";
import {
  CheckCircle2,
  Download,
  FileJson,
  Printer,
  ShieldAlert,
} from "lucide-react";
import { useDatumStore } from "@/store/useDatumStore";
import type { AuditReport } from "@/lib/types";
import {
  formatInchesToFeetInches,
  polygonAreaSqFeet,
  polygonCentroid,
} from "@/lib/geometry/utils";
import { ArchitecturalFixtures } from "./ArchitecturalFixtures";
import { ViolationOverlay } from "./ViolationOverlay";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";

interface AuditReportModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  report: AuditReport;
}

export function AuditReportModal({
  open,
  onOpenChange,
  report,
}: AuditReportModalProps) {
  const plan = useDatumStore((s) => s.plan);
  const rules = useDatumStore((s) => s.rules);
  const layers = useDatumStore((s) => s.layers);

  const reportSvgRef = React.useRef<SVGSVGElement>(null);
  const reportSheetRef = React.useRef<HTMLDivElement>(null);

  const totalSqFt = Math.round((plan.widthInches * plan.heightInches) / 144);
  const dateStr = new Date().toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });

  const handleDownloadSvg = () => {
    const svgEl = reportSvgRef.current;
    if (!svgEl) return;
    const serializer = new XMLSerializer();
    const source = `<?xml version="1.0" encoding="UTF-8"?>\n${serializer.serializeToString(svgEl)}`;
    const blob = new Blob([source], { type: "image/svg+xml;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `datum-audit-${plan.id}.svg`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadJson = () => {
    const payload = {
      generatedAt: new Date().toISOString(),
      engine: "Datum Deterministic CAD Geometry Engine v1.0",
      plan,
      activeRules: rules.filter((r) => r.enabled ?? true),
      audit: report,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `datum-audit-${plan.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrintPdf = () => {
    const sheetEl = reportSheetRef.current;
    if (!sheetEl) {
      window.print();
      return;
    }

    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      window.print();
      return;
    }

    const headStyles = Array.from(
      document.querySelectorAll('style, link[rel="stylesheet"]')
    )
      .map((node) => node.outerHTML)
      .join("\n");

    doc.open();
    doc.write(`<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>Datum Permit Pre-Flight Audit — ${plan.name}</title>
    ${headStyles}
    <style>
      @page { size: portrait; margin: 0.45in; }
      html, body {
        background: #ffffff !important;
        color: #0f172a !important;
        margin: 0 !important;
        padding: 0 !important;
        width: 100% !important;
        height: auto !important;
        overflow: visible !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      .print-sheet-root {
        border: none !important;
        box-shadow: none !important;
        border-radius: 0 !important;
        padding: 0 !important;
        margin: 0 !important;
        width: 100% !important;
      }
    </style>
  </head>
  <body>
    <div class="print-sheet-root">${sheetEl.innerHTML}</div>
  </body>
</html>`);
    doc.close();

    const triggerPrint = () => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1500);
    };

    if (iframe.contentWindow?.document.readyState === "complete") {
      setTimeout(triggerPrint, 250);
    } else {
      iframe.onload = () => setTimeout(triggerPrint, 250);
    }
  };

  const pad = 28;
  const viewBox = `${-pad} ${-pad} ${plan.widthInches + pad * 2} ${
    plan.heightInches + pad * 2
  }`;

  const doorGeomMap = new Map(report.doorGeometries.map((g) => [g.doorId, g]));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="print-only-report max-h-[90vh] overflow-y-auto sm:max-w-4xl">
        <DialogHeader className="no-print">
          <DialogTitle>Permit Pre-Flight Compliance Audit Report</DialogTitle>
          <DialogDescription>
            Deterministic geometric verification report ready for permit
            submission, plan-check redline review, or archival export.
          </DialogDescription>
        </DialogHeader>

        {/* Printable Report Sheet */}
        <div
          ref={reportSheetRef}
          className="rounded-lg border border-[#1E2633] bg-white p-6 text-slate-900 shadow-inner selection:bg-slate-900 selection:text-white"
        >
          {/* Report Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs font-bold tracking-[0.16em] text-slate-900">
                  DATUM // PERMIT PRE-FLIGHT AUDIT
                </span>
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-600">
                  {plan.occupancy}
                </span>
              </div>
              <h2 className="mt-1 text-xl font-bold tracking-tight text-slate-950">
                {plan.name}
              </h2>
              <p className="text-xs text-slate-600">
                {plan.subtitle ?? `${totalSqFt} sq ft`} · Footprint:{" "}
                <span className="font-mono">
                  {formatInchesToFeetInches(plan.widthInches)} ×{" "}
                  {formatInchesToFeetInches(plan.heightInches)}
                </span>{" "}
                · Audited {dateStr}
              </p>
            </div>

            <div
              className={`flex items-center gap-2.5 rounded-lg border px-3.5 py-2 ${
                report.violations.length === 0
                  ? "border-emerald-300 bg-emerald-50 text-emerald-800"
                  : "border-rose-300 bg-rose-50 text-rose-800"
              }`}
            >
              {report.violations.length === 0 ? (
                <CheckCircle2 className="size-5 text-emerald-600" />
              ) : (
                <ShieldAlert className="size-5 text-rose-600" />
              )}
              <div className="leading-tight">
                <div className="font-mono text-lg font-bold">
                  {report.score}%
                </div>
                <div className="text-[10px] font-semibold uppercase">
                  {report.violations.length === 0
                    ? "Permit Ready"
                    : `${report.criticalCount} Critical · ${report.warningCount} Warn`}
                </div>
              </div>
            </div>
          </div>

          {/* Annotated Blueprint SVG */}
          <div className="mt-5 overflow-hidden rounded-md border border-slate-200 bg-slate-50 p-3">
            <div className="mb-2 flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate-500">
              <span>Annotated Spatial Compliance Plan (1 unit = 1 in)</span>
              <span>
                {report.passedChecks}/{report.totalChecks} Checks Passed
              </span>
            </div>
            <svg
              ref={reportSvgRef}
              xmlns="http://www.w3.org/2000/svg"
              viewBox={viewBox}
              className="mx-auto max-h-[300px] w-full"
            >
              <rect
                x={-pad}
                y={-pad}
                width={plan.widthInches + pad * 2}
                height={plan.heightInches + pad * 2}
                fill="#FFFFFF"
              />
              {/* Rooms */}
              {plan.rooms.map((room) => {
                const centroid = polygonCentroid(room.polygon);
                const sqFt = Math.round(polygonAreaSqFeet(room.polygon));
                return (
                  <g key={room.id}>
                    <polygon
                      points={room.polygon.map((p) => `${p.x},${p.y}`).join(" ")}
                      fill={room.type === "bathroom" ? "#F0F9FF" : "#F8FAFC"}
                      stroke="#CBD5E1"
                      strokeWidth={0.75}
                    />
                    <text
                      x={centroid.x}
                      y={centroid.y - 3}
                      textAnchor="middle"
                      fill="#334155"
                      fontSize={7}
                      fontWeight={700}
                      fontFamily="sans-serif"
                    >
                      {room.name.toUpperCase()}
                    </text>
                    <text
                      x={centroid.x}
                      y={centroid.y + 6}
                      textAnchor="middle"
                      fill="#64748B"
                      fontSize={5.8}
                      fontFamily="monospace"
                    >
                      {sqFt} SF
                    </text>
                  </g>
                );
              })}

              {/* Architectural Fixtures */}
              {layers.fixtures && (
                <ArchitecturalFixtures plan={plan} printLightMode />
              )}

              {/* Walls */}
              {plan.walls.map((w) => (
                <line
                  key={w.id}
                  x1={w.start.x}
                  y1={w.start.y}
                  x2={w.end.x}
                  y2={w.end.y}
                  stroke={w.isExterior ? "#0F172A" : "#334155"}
                  strokeWidth={w.thickness}
                  strokeLinecap="square"
                />
              ))}

              {/* Doors */}
              {plan.doors.map((door) => {
                const geom = doorGeomMap.get(door.id);
                if (!geom) return null;
                const arcPath =
                  geom.swingArcPoints.length > 1
                    ? geom.swingArcPoints
                        .map(
                          (p, i) =>
                            `${i === 0 ? "M" : "L"} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`
                        )
                        .join(" ")
                    : "";
                return (
                  <g key={door.id}>
                    <line
                      x1={geom.jambStart.x}
                      y1={geom.jambStart.y}
                      x2={geom.jambEnd.x}
                      y2={geom.jambEnd.y}
                      stroke="#FFFFFF"
                      strokeWidth={7}
                    />
                    {door.type === "hinged" ? (
                      <>
                        <line
                          x1={geom.hingePoint.x}
                          y1={geom.hingePoint.y}
                          x2={geom.leafEndOpen.x}
                          y2={geom.leafEndOpen.y}
                          stroke="#0F172A"
                          strokeWidth={1.6}
                        />
                        {arcPath && (
                          <path
                            d={arcPath}
                            fill="none"
                            stroke="#64748B"
                            strokeWidth={0.9}
                            strokeDasharray="3 2"
                          />
                        )}
                      </>
                    ) : (
                      <line
                        x1={geom.jambStart.x}
                        y1={geom.jambStart.y}
                        x2={geom.jambEnd.x}
                        y2={geom.jambEnd.y}
                        stroke="#0F172A"
                        strokeWidth={1.8}
                        strokeDasharray="4 2"
                      />
                    )}
                  </g>
                );
              })}

              {/* Compliance Overlays in High-Contrast Print Mode */}
              <ViolationOverlay
                report={report}
                layers={layers}
                selectedViolationId={null}
                printLightMode
                showAllCallouts
              />
            </svg>
          </div>

          {/* Violations Table */}
          <div className="mt-5">
            <h3 className="mb-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-700">
              Code Compliance Findings ({report.violations.length})
            </h3>
            {report.violations.length === 0 ? (
              <div className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-800">
                Zero code deficiencies detected across all active IBC, IRC, ADA,
                and compiled municipal rules.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-md border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 font-mono text-[10px] uppercase text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Code</th>
                      <th className="px-3 py-2">Severity</th>
                      <th className="px-3 py-2">Finding</th>
                      <th className="px-3 py-2 text-right">Measured</th>
                      <th className="px-3 py-2 text-right">Required</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {report.violations.map((v) => (
                      <tr key={v.id}>
                        <td className="whitespace-nowrap px-3 py-2 font-mono font-semibold text-slate-900">
                          {v.code}
                        </td>
                        <td className="px-3 py-2">
                          <span
                            className={`inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                              v.severity === "critical"
                                ? "bg-rose-100 text-rose-700"
                                : "bg-amber-100 text-amber-800"
                            }`}
                          >
                            {v.severity}
                          </span>
                        </td>
                        <td className="px-3 py-2">
                          <div className="font-semibold text-slate-900">
                            {v.title}
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {v.message}
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-semibold text-rose-700">
                          {v.unit === "bool"
                            ? "Missing"
                            : `${v.measuredValue}${v.unit === "in" ? '"' : ` ${v.unit}`}`}
                        </td>
                        <td className="whitespace-nowrap px-3 py-2 text-right font-mono font-semibold text-emerald-700">
                          {v.unit === "bool"
                            ? "Required"
                            : `${v.requiredValue}${v.unit === "in" ? '"' : ` ${v.unit}`}`}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Room Area Schedule */}
          <div className="mt-5">
            <h3 className="mb-2 font-mono text-xs font-bold uppercase tracking-wider text-slate-700">
              Room Schedule
            </h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {plan.rooms.map((room) => (
                <div
                  key={room.id}
                  className="flex items-center justify-between rounded border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs"
                >
                  <span className="font-medium text-slate-800">{room.name}</span>
                  <span className="font-mono text-[11px] text-slate-600">
                    {Math.round(polygonAreaSqFeet(room.polygon))} SF
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        <DialogFooter className="no-print flex-wrap justify-between gap-2 sm:justify-between">
          <div className="flex items-center gap-1.5">
            <Badge variant="secondary" className="font-mono">
              {report.totalChecks} deterministic checks
            </Badge>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleDownloadJson}>
              <FileJson className="size-3.5" />
              Export JSON
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadSvg}>
              <Download className="size-3.5" />
              Download SVG
            </Button>
            <Button variant="default" size="sm" onClick={handlePrintPdf}>
              <Printer className="size-3.5" />
              Print / Save PDF
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
