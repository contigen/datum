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

/** Generates a clean monochrome architectural floor plan scan for quick testing */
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

  // Pure white architectural sheet
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, width, height);

  // Subtle grey wet-zone fills (Bath & Kitchen)
  ctx.fillStyle = "#F2F3F5";
  ctx.fillRect(64, 58, 108, 146);
  ctx.fillRect(390, 58, 186, 176);

  // Crisp solid black exterior & interior walls
  ctx.strokeStyle = "#000000";
  ctx.lineWidth = 7;
  ctx.strokeRect(64, 58, 512, 304);

  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(172, 58);
  ctx.lineTo(172, 204);
  ctx.moveTo(64, 204);
  ctx.lineTo(316, 204);
  ctx.moveTo(64, 248);
  ctx.lineTo(316, 248);
  ctx.moveTo(316, 248);
  ctx.lineTo(316, 362);
  ctx.stroke();

  // Architectural room labels
  ctx.fillStyle = "#18181B";
  ctx.font = "600 11px monospace";
  ctx.fillText("BATHROOM", 88, 134);
  ctx.fillText("HALLWAY", 156, 230);
  ctx.fillText("BEDROOM", 156, 310);
  ctx.fillText("LIVING", 252, 134);
  ctx.fillText("KITCHEN", 456, 144);
  ctx.fillText("DINING", 442, 304);

  // Overall top dimension string
  ctx.strokeStyle = "#52525B";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(64, 34);
  ctx.lineTo(576, 34);
  ctx.moveTo(64, 28);
  ctx.lineTo(64, 42);
  ctx.moveTo(576, 28);
  ctx.lineTo(576, 42);
  ctx.stroke();
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(276, 24, 90, 18);
  ctx.fillStyle = "#27272A";
  ctx.font = "600 11px monospace";
  ctx.fillText(`28'-0" (336")`, 280, 37);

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
  const [planName, setPlanName] = React.useState("Imported Floor Plan");
  const [occupancy, setOccupancy] = React.useState<OccupancyType>("residential");
  const [realInches, setRealInches] = React.useState("336");
  const [lineStart, setLineStart] = React.useState<Point | null>(null);
  const [lineEnd, setLineEnd] = React.useState<Point | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const [isDragOver, setIsDragOver] = React.useState(false);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const stageRef = React.useRef<HTMLDivElement>(null);

  const loadImageFile = (file: File) => {
    if (!file.type.startsWith("image/")) {
      setError("Please upload a PNG, JPG, or WebP floor plan image.");
      return;
    }
    setError(null);
    const baseName = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
    if (baseName) setPlanName(baseName);

    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      const img = new Image();
      img.onload = () => {
        const maxSide = 1024;
        let w = img.naturalWidth;
        let h = img.naturalHeight;
        if (w > maxSide || h > maxSide) {
          const ratio = Math.min(maxSide / w, maxSide / h);
          w = Math.round(w * ratio);
          h = Math.round(h * ratio);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.fillStyle = "#ffffff";
          ctx.fillRect(0, 0, w, h);
          ctx.drawImage(img, 0, 0, w, h);
          setImageDataUrl(canvas.toDataURL("image/jpeg", 0.85));
        } else {
          setImageDataUrl(result);
        }
        setImgDims({ width: w, height: h });
        setLineStart(null);
        setLineEnd(null);
      };
      img.src = result;
    };
    reader.readAsDataURL(file);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadImageFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadImageFile(file);
  };

  const handleLoadSample = () => {
    const sample = generateSampleBlueprintDataUrl();
    setImageDataUrl(sample.dataUrl);
    setImgDims({ width: sample.width, height: sample.height });
    setPlanName("Sample 28x18 Floor Plan");
    setLineStart({ x: 64, y: 58 });
    setLineEnd({ x: 576, y: 58 });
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
      setError(
        "Upload a floor plan image and draw a calibration line with a valid real-world dimension in inches."
      );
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
      if (!res.ok) {
        const errBody = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(errBody.error || "Failed to parse floor plan image");
      }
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
            Upload your own PNG or JPG floor plan, draw one reference line
            across a known dimension, and vectorize it into editable CAD
            geometry.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-5">
          <div className="sm:col-span-3">
            <label className="mb-1 block text-[11px] font-medium text-[#8B93A3]">
              Plan Name
            </label>
            <Input
              value={planName}
              onChange={(e) => setPlanName(e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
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
                  {occ}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Image upload (click or drag-and-drop) / interactive scale calibration stage */}
        {!imageDataUrl ? (
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragOver(true);
            }}
            onDragLeave={() => setIsDragOver(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed px-6 py-10 text-center transition-colors ${
              isDragOver
                ? "border-white/40 bg-white/[0.04]"
                : "border-white/[0.14] bg-[#0A0B0E]"
            }`}
          >
            <Upload className="size-6 text-[#7A8394]" />
            <div>
              <div className="text-xs font-medium text-white">
                Drag &amp; drop your floor plan PNG or JPG here
              </div>
              <p className="mt-0.5 text-[11px] text-[#6D7687]">
                Upload any architectural drawing, sketch, or blueprint scan to calibrate
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[6px] bg-[#F2F4F8] px-3 text-xs font-medium text-[#0A0B0E] hover:bg-white">
                <Upload className="size-3.5" />
                Upload Floor Plan
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleFileChange}
                />
              </label>
              <Button variant="outline" size="sm" onClick={handleLoadSample}>
                <ScanLine className="size-3.5 text-[#9AA3B2]" />
                Try Sample Sheet
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="flex items-center gap-1.5 text-[#D7DCE5]">
                <Ruler className="size-3.5 text-sky-400" />
                Click &amp; drag across a known wall or doorway to calibrate scale
              </span>
              <button
                type="button"
                onClick={() => {
                  setImageDataUrl(null);
                  setLineStart(null);
                  setLineEnd(null);
                  setError(null);
                }}
                className="text-[#8B93A3] underline hover:text-white cursor-pointer"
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
              className="relative aspect-[16/10] w-full cursor-crosshair overflow-hidden rounded-lg border border-white/[0.12] bg-white select-none"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={imageDataUrl}
                alt="Uploaded floor plan for calibration"
                className="pointer-events-none size-full object-contain"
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
                    stroke="#0284C7"
                    strokeWidth={3}
                    strokeDasharray="8 4"
                  />
                  <circle cx={lineStart.x} cy={lineStart.y} r={5.5} fill="#0284C7" />
                  <circle cx={lineEnd.x} cy={lineEnd.y} r={5.5} fill="#0284C7" />
                </svg>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-white/[0.08] bg-[#0A0B0E] px-3 py-2">
              <div className="flex items-center gap-2">
                <span className="font-mono text-[11px] text-[#7A8394]">
                  DRAWN LINE:
                </span>
                <Badge variant="default" className="font-mono">
                  {pixelLength.toFixed(1)} px
                </Badge>
              </div>
              <div className="flex items-center gap-2">
                <label className="font-mono text-[11px] text-[#7A8394]">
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
