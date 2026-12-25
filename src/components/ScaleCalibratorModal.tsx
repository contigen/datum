"use client";

import * as React from "react";
import { ImageUp, Loader2, Ruler, ScanLine, Upload } from "lucide-react";
import { useDatumStore } from "@/store/useDatumStore";
import type { FloorPlan, OccupancyType, Point } from "@/lib/types";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";

interface ScaleCalibratorModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function generateSampleBlueprintDataUrl(): {
  dataUrl: string;
  width: number;
  height: number;
} {
  const width = 640;
  const height = 420;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return { dataUrl: "", width, height };

  // Classic architectural blueprint scan look
  ctx.fillStyle = "#0C1524";
  ctx.fillRect(0, 0, width, height);

  // Subtle grid
  ctx.strokeStyle = "rgba(56, 189, 248, 0.08)";
  ctx.lineWidth = 1;
  for (let x = 0; x < width; x += 20) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, height);
    ctx.stroke();
  }
  for (let y = 0; y < height; y += 20) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  // Drawn floor plan walls
  ctx.strokeStyle = "#E2E8F0";
  ctx.lineWidth = 5;
  ctx.strokeRect(60, 50, 520, 320);

  // Interior walls
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(165, 50);
  ctx.lineTo(165, 190);
  ctx.moveTo(60, 190);
  ctx.lineTo(320, 190);
  ctx.moveTo(60, 240);
  ctx.lineTo(320, 240);
  ctx.moveTo(320, 240);
  ctx.lineTo(320, 370);
  ctx.stroke();

  // Room labels
  ctx.fillStyle = "#94A3B8";
  ctx.font = "600 13px monospace";
  ctx.fillText("BATH", 92, 125);
  ctx.fillText("HALL", 160, 220);
  ctx.fillText("BEDROOM", 150, 310);
  ctx.fillText("LIVING / STUDIO", 370, 200);

  // Scale reference dimension bar along top wall
  ctx.strokeStyle = "#38BDF8";
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(60, 32);
  ctx.lineTo(580, 32);
  ctx.stroke();
  ctx.fillStyle = "#38BDF8";
  ctx.font = "600 12px monospace";
  ctx.fillText('28\' 0" (336")', 270, 24);

  return { dataUrl: canvas.toDataURL("image/png"), width, height };
}

export function ScaleCalibratorModal({
  open,
  onOpenChange,
}: ScaleCalibratorModalProps) {
  const setPlan = useDatumStore((s) => s.setPlan);
  const setDemoModeNotice = useDatumStore((s) => s.setDemoModeNotice);

  const [imageDataUrl, setImageDataUrl] = React.useState<string | null>(null);
  const [imgDims, setImgDims] = React.useState<{ width: number; height: number }>({
    width: 640,
    height: 420,
  });
  const [planName, setPlanName] = React.useState("Backyard Studio Import");
  const [occupancy, setOccupancy] = React.useState<OccupancyType>("residential");
  const [realInches, setRealInches] = React.useState("336");
  const [lineStart, setLineStart] = React.useState<Point | null>(null);
  const [lineEnd, setLineEnd] = React.useState<Point | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const stageRef = React.useRef<HTMLDivElement>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const img = new Image();
      img.onload = () => {
        setImgDims({ width: img.naturalWidth, height: img.naturalHeight });
        setImageDataUrl(result);
        setLineStart(null);
        setLineEnd(null);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handleLoadSample = () => {
    const sample = generateSampleBlueprintDataUrl();
    setImageDataUrl(sample.dataUrl);
    setImgDims({ width: sample.width, height: sample.height });
    setLineStart({ x: 60, y: 50 });
    setLineEnd({ x: 580, y: 50 });
    setRealInches("336");
    setError(null);
  };

  const getStageCoords = (e: React.PointerEvent<HTMLDivElement>): Point => {
    const el = stageRef.current;
    if (!el) return { x: 0, y: 0 };
    const rect = el.getBoundingClientRect();
    const scaleX = imgDims.width / rect.width;
    const scaleY = imgDims.height / rect.height;
    return {
      x: Math.max(0, Math.min(imgDims.width, (e.clientX - rect.left) * scaleX)),
      y: Math.max(0, Math.min(imgDims.height, (e.clientY - rect.top) * scaleY)),
    };
  };

  const pixelLength =
    lineStart && lineEnd
      ? Math.hypot(lineEnd.x - lineStart.x, lineEnd.y - lineStart.y)
      : 0;

  const handleImport = async () => {
    const inchesNum = Number(realInches);
    if (!imageDataUrl || pixelLength < 8 || !Number.isFinite(inchesNum) || inchesNum <= 0) {
      setError("Upload an image and draw a calibration line with a valid real-world dimension in inches.");
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/parse-image", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageDataUrl,
          planName,
          occupancy,
          pixelLength,
          realInches: inchesNum,
          imageWidthPx: imgDims.width,
          imageHeightPx: imgDims.height,
        }),
      });
      if (!res.ok) throw new Error("Failed to parse floor plan image");
      const data = (await res.json()) as {
        plan: FloorPlan;
        demoMode?: boolean;
      };
      if (data.demoMode) setDemoModeNotice(true);
      setPlan(data.plan);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ImageUp className="size-4 text-[#9AA3B2]" />
            Import &amp; Scale-Calibrate Floor Plan
          </DialogTitle>
          <DialogDescription>
            Upload a PNG or JPG floor plan, draw one reference line across a
            known dimension, and vectorize it into editable CAD geometry.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <label className="mb-1 block text-[11px] font-medium text-[#8B93A3]">
              Plan Name
            </label>
            <Input
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-medium text-[#8B93A3]">
              Occupancy
            </label>
            <div className="grid grid-cols-2 gap-1 rounded-[6px] border border-white/[0.1] bg-[#0A0B0E] p-0.5">
              {(["residential", "commercial"] as OccupancyType[]).map((occ) => (
                <button
                  key={occ}
                  type="button"
                  onClick={() => setOccupancy(occ)}
                  className={`rounded py-1 text-[11px] capitalize transition-colors cursor-pointer ${
                    occupancy === occ
                      ? "bg-[#F2F4F8] text-[#0A0B0E] font-semibold"
                      : "text-[#7A8394] hover:text-white"
                  }`}
                >
                  {occ === "residential" ? "Res" : "Comm"}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Image upload / interactive scale calibration stage */}
        {!imageDataUrl ? (
          <div className="flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-white/[0.14] bg-[#0A0B0E] px-6 py-10 text-center">
            <Upload className="size-6 text-[#7A8394]" />
            <div>
              <div className="text-xs font-medium text-white">
                Drop a floor plan PNG or JPG to calibrate
              </div>
              <p className="mt-0.5 text-[11px] text-[#6D7687]">
                Or load a built-in architectural scan to test calibration
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[6px] border border-white/[0.1] bg-white/[0.04] px-3 text-xs font-medium text-[#E4E8F0] hover:bg-white/[0.08]">
                <Upload className="size-3.5" />
                Choose Image
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </label>
              <Button variant="outline" size="sm" onClick={handleLoadSample}>
                <ScanLine className="size-3.5 text-[#9AA3B2]" />
                Load Sample Scan
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-cyan-300">
                <Ruler className="size-3.5" />
                Click &amp; drag on the blueprint to set your calibration line
              </span>
              <button
                type="button"
                onClick={() => {
                  setImageDataUrl(null);
                  setLineStart(null);
                  setLineEnd(null);
                }}
                className="text-slate-400 underline hover:text-white cursor-pointer"
              >
                Replace Image
              </button>
            </div>

            <div
              ref={stageRef}
              onPointerDown={(e) => {
                const pt = getStageCoords(e);
                setLineStart(pt);
                setLineEnd(pt);
                setDragging(true);
              }}
              onPointerMove={(e) => {
                if (!dragging) return;
                setLineEnd(getStageCoords(e));
              }}
              onPointerUp={() => setDragging(false)}
              className="relative aspect-[16/10] w-full cursor-crosshair overflow-hidden rounded-lg border border-[#1E2633] bg-[#080A0E] select-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageDataUrl}
                alt="Uploaded floor plan for calibration"
                className="pointer-events-none size-full object-fill opacity-90"
              />
              {lineStart && lineEnd && (
                <svg
                  viewBox={`0 0 ${imgDims.width} ${imgDims.height}`}
                  preserveAspectRatio="none"
                  className="pointer-events-none absolute inset-0 size-full"
                >
                  <line
                    x1={lineStart.x}
                    y1={lineStart.y}
                    x2={lineEnd.x}
                    y2={lineEnd.y}
                    stroke="#22D3EE"
                    strokeWidth={3}
                    strokeDasharray="8 4"
                  />
                  <circle cx={lineStart.x} cy={lineStart.y} r={6} fill="#22D3EE" />
                  <circle cx={lineEnd.x} cy={lineEnd.y} r={6} fill="#22D3EE" />
                </svg>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-[#1E2633] bg-[#090C11] px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-slate-400">
                  DRAWN LINE:
                </span>
                <Badge variant="default" className="font-mono">
                  {pixelLength.toFixed(1)} px
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <label className="font-mono text-[11px] text-slate-400">
                  REAL LENGTH (INCHES):
                </label>
                <Input
                  type="number"
                  min={6}
                  value={realInches}
                  onChange={(e) => setRealInches(e.target.value)}
                  className="h-7 w-24 font-mono text-xs"
                />
                {pixelLength > 5 && Number(realInches) > 0 && (
                  <span className="font-mono text-[10px] text-emerald-400">
                    {(Number(realInches) / pixelLength).toFixed(3)}&quot;/px
                  </span>
                )}
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-md border border-rose-500/35 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            {error}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => void handleImport()}
            disabled={loading || !imageDataUrl || pixelLength < 8}
          >
            {loading ? (
              <>
                <Loader2 className="size-3.5 animate-spin" />
                Vectorizing Plan…
              </>
            ) : (
              <>
                <ScanLine className="size-3.5" />
                Vectorize &amp; Open in CAD
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
