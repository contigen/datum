"use client";

import * as React from "react";
import {
  Layers,
  Magnet,
  Maximize2,
  MousePointer2,
  RotateCcw,
  Ruler,
} from "lucide-react";
import { useDatumStore } from "@/store/useDatumStore";
import type { LayerVisibility } from "@/lib/types";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Switch } from "@/components/ui/switch";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

const LAYER_LABELS: Array<{ key: keyof LayerVisibility; label: string; desc: string }> = [
  { key: "grid", label: "Drafting Grid", desc: "1 ft dots / 4 ft structural bays" },
  { key: "fixtures", label: "Fixtures & Furniture", desc: "Plumbing, millwork & furnishings" },
  { key: "dimensions", label: "Dimensions & Labels", desc: "Exterior chains & room areas" },
  { key: "adaCircles", label: "ADA Turning Circles", desc: '60" wheelchair clearance rings' },
  { key: "egressPaths", label: "Egress Paths", desc: "Governing A* exit travel vector" },
  { key: "doorSwings", label: "Door Swings", desc: "90° architectural clearance arcs" },
];

export function LeftToolRail() {
  const tool = useDatumStore((s) => s.tool);
  const setTool = useDatumStore((s) => s.setTool);
  const snapInches = useDatumStore((s) => s.snapInches);
  const setSnapInches = useDatumStore((s) => s.setSnapInches);
  const layers = useDatumStore((s) => s.layers);
  const toggleLayer = useDatumStore((s) => s.toggleLayer);
  const triggerFitView = useDatumStore((s) => s.triggerFitView);
  const resetPreset = useDatumStore((s) => s.resetPreset);
  const setMeasurement = useDatumStore((s) => s.setMeasurement);

  return (
    <aside className="no-print flex w-11 shrink-0 flex-col items-center justify-between border-r border-white/[0.07] bg-[#111318] py-2.5 select-none">
      <div className="flex flex-col items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setTool("select")}
              aria-label="Select and drag walls"
              className={
                tool === "select"
                  ? "bg-white/[0.1] text-white"
                  : "text-[#7A8394] hover:text-white"
              }
            >
              <MousePointer2 className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            Select / Move Walls <span className="ml-1 font-mono text-[#8B93A3]">V</span>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setTool("measure");
                setMeasurement(null);
              }}
              aria-label="Measure distance"
              className={
                tool === "measure"
                  ? "bg-white/[0.1] text-white"
                  : "text-[#7A8394] hover:text-white"
              }
            >
              <Ruler className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            Measure <span className="ml-1 font-mono text-[#8B93A3]">M</span>
          </TooltipContent>
        </Tooltip>

        <div className="my-1.5 h-px w-5 bg-white/[0.08]" />

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setSnapInches(snapInches === 1 ? 6 : 1)}
              aria-label="Toggle grid snap increment"
              className="relative text-[#8B93A3] hover:text-white"
            >
              <Magnet className="size-3.5" />
              <span className="absolute right-0 bottom-0 rounded bg-[#111318] px-0.5 font-mono text-[8px] font-semibold text-[#D7DCE5]">
                {snapInches}&quot;
              </span>
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            Snap increment: {snapInches}&quot; (click to switch 1&quot; / 6&quot;)
          </TooltipContent>
        </Tooltip>

        <Popover>
          <Tooltip>
            <TooltipTrigger asChild>
              <PopoverTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label="Toggle CAD layers"
                  className="text-[#8B93A3] hover:text-white"
                >
                  <Layers className="size-3.5" />
                </Button>
              </PopoverTrigger>
            </TooltipTrigger>
            <TooltipContent side="right">Display Layers</TooltipContent>
          </Tooltip>
          <PopoverContent side="right" align="start" className="w-64 p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-medium text-white">Layers</span>
              <span className="font-mono text-[10px] text-[#6D7687]">
                {Object.values(layers).filter(Boolean).length}/{LAYER_LABELS.length} visible
              </span>
            </div>
            <div className="flex flex-col gap-3">
              {LAYER_LABELS.map((item) => (
                <label
                  key={item.key}
                  className="flex cursor-pointer items-center justify-between gap-2"
                >
                  <div className="flex flex-col">
                    <span className="text-xs text-[#E4E8F0]">{item.label}</span>
                    <span className="text-[10.5px] text-[#6D7687]">{item.desc}</span>
                  </div>
                  <Switch
                    checked={layers[item.key]}
                    onCheckedChange={() => toggleLayer(item.key)}
                  />
                </label>
              ))}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      <div className="flex flex-col items-center gap-1">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={triggerFitView}
              aria-label="Zoom to fit blueprint"
              className="text-[#7A8394] hover:text-white"
            >
              <Maximize2 className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">
            Zoom to Fit <span className="ml-1 font-mono text-[#8B93A3]">F</span>
          </TooltipContent>
        </Tooltip>

        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={resetPreset}
              aria-label="Reset blueprint to preset default"
              className="text-[#7A8394] hover:text-white"
            >
              <RotateCcw className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="right">Reset Geometry</TooltipContent>
        </Tooltip>
      </div>
    </aside>
  );
}
