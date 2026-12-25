"use client";

import * as React from "react";
import type { FloorPlan } from "@/lib/types";

interface SiteContextProps {
  plan: FloorPlan;
  isPaper: boolean;
}

/**
 * Pure monochrome architectural CAD exterior elements (entry porch with steps,
 * parallel-lined timber deck, commercial sidewalk/exit stair) matching Revit / AutoCAD / Meltflex.
 * Zero decorative lawns, zero watercolor trees, zero color clutter.
 */
export function SiteContext({ plan, isPaper }: SiteContextProps) {
  const stroke = isPaper ? "#3F3F46" : "#475569";
  const fine = isPaper ? "#D4D4D8" : "#252C3B";
  const bg = isPaper ? "#FFFFFF" : "#11141B";
  const textCol = isPaper ? "#71717A" : "#64748B";

  const w = plan.widthInches;
  const h = plan.heightInches;

  if (plan.occupancy === "residential") {
    const exitDoor = plan.doors.find((d) => d.isExit);
    const stoopY = exitDoor ? exitDoor.offset - 16 : h * 0.62;
    const stoopH = 68;
    const stoopW = 38;

    const deckW = Math.min(162, w * 0.52);
    const deckX = w - deckW;

    return (
      <g className="pointer-events-none">
        {/* Clean Monochrome Entry Stoop & Steps */}
        <g>
          <rect x={w + 3} y={stoopY} width={stoopW} height={stoopH} fill={bg} stroke={stroke} strokeWidth={0.65} />
          <rect x={w + 3 + stoopW} y={stoopY + 14} width={16} height={stoopH - 28} fill={bg} stroke={stroke} strokeWidth={0.6} />
          <line x1={w + 3 + stoopW + 5.5} y1={stoopY + 14} x2={w + 3 + stoopW + 5.5} y2={stoopY + stoopH - 14} stroke={fine} strokeWidth={0.55} />
          <line x1={w + 3 + stoopW + 11} y1={stoopY + 14} x2={w + 3 + stoopW + 11} y2={stoopY + stoopH - 14} stroke={fine} strokeWidth={0.55} />
          <rect x={w + stoopW - 1.5} y={stoopY + 1} width={4} height={4} fill={isPaper ? "#000000" : "#94A3B8"} />
          <rect x={w + stoopW - 1.5} y={stoopY + stoopH - 5} width={4} height={4} fill={isPaper ? "#000000" : "#94A3B8"} />
          <text
            x={w + 22}
            y={stoopY + stoopH / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fill={textCol}
            fontSize={4.8}
            fontFamily="var(--font-geist-mono), monospace"
            letterSpacing="0.08em"
          >
            PORCH
          </text>
        </g>

        {/* Clean Monochrome Deck (Parallel CAD Lines) */}
        <g>
          <rect x={deckX} y={h + 3} width={deckW} height={40} fill={bg} stroke={stroke} strokeWidth={0.65} />
          {Array.from({ length: 7 }).map((_, i) => (
            <line
              key={i}
              x1={deckX}
              y1={h + 3 + (i + 1) * 5}
              x2={deckX + deckW}
              y2={h + 3 + (i + 1) * 5}
              stroke={fine}
              strokeWidth={0.45}
            />
          ))}
          <rect
            x={deckX + deckW / 2 - 22}
            y={h + 18}
            width={44}
            height={10}
            fill={bg}
          />
          <text
            x={deckX + deckW / 2}
            y={h + 23}
            textAnchor="middle"
            dominantBaseline="central"
            fill={textCol}
            fontSize={4.8}
            fontFamily="var(--font-geist-mono), monospace"
            letterSpacing="0.08em"
          >
            DECK
          </text>
        </g>
      </g>
    );
  }

  return (
    <g className="pointer-events-none">
      <g>
        <rect x={-46} y={14} width={43} height={h - 28} fill={bg} stroke={fine} strokeWidth={0.65} />
        {Array.from({ length: Math.floor((h - 28) / 36) }).map((_, i) => (
          <line key={i} x1={-46} y1={14 + (i + 1) * 36} x2={-3} y2={14 + (i + 1) * 36} stroke={fine} strokeWidth={0.45} />
        ))}
        <text
          x={-24}
          y={h / 2}
          textAnchor="middle"
          transform={`rotate(-90, -24, ${h / 2})`}
          fill={textCol}
          fontSize={4.8}
          fontFamily="var(--font-geist-mono), monospace"
          letterSpacing="0.1em"
        >
          {plan.id === "corner-cafe" ? "SIDEWALK" : "LOBBY"}
        </text>
      </g>

      <g>
        <rect x={w + 3} y={h * 0.34} width={38} height={74} fill={bg} stroke={stroke} strokeWidth={0.65} />
        {[0, 1, 2, 3, 4].map((i) => (
          <line key={i} x1={w + 14 + i * 5.5} y1={h * 0.34} x2={w + 14 + i * 5.5} y2={h * 0.34 + 74} stroke={fine} strokeWidth={0.55} />
        ))}
        <text x={w + 22} y={h * 0.34 - 5} textAnchor="middle" fill={textCol} fontSize={4.6} fontFamily="var(--font-geist-mono), monospace">
          STAIR
        </text>
      </g>
    </g>
  );
}
