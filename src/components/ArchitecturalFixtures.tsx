"use client";

import * as React from "react";
import type { FloorPlan, Room } from "@/lib/types";
import { getRoomBox } from "@/lib/geometry/fixtures";

interface ArchitecturalFixturesProps {
  plan: FloorPlan;
  printLightMode?: boolean;
}

/** Crisp monochrome CAD chair outline (white fill, thin neutral ink stroke) */
function CadChair({
  x,
  y,
  angle = 0,
  stroke,
  fill,
}: {
  x: number;
  y: number;
  angle?: number;
  stroke: string;
  fill: string;
}) {
  return (
    <g transform={`translate(${x}, ${y}) rotate(${angle})`}>
      <rect
        x={-6}
        y={-5}
        width={12}
        height={10}
        rx={1.5}
        fill={fill}
        stroke={stroke}
        strokeWidth={0.55}
      />
      <path
        d="M -6 -2.2 C -6 -6.2, 6 -6.2, 6 -2.2"
        fill="none"
        stroke={stroke}
        strokeWidth={0.95}
        strokeLinecap="round"
      />
    </g>
  );
}

/**
 * Pure monochrome architectural CAD line-art fixtures (AutoCAD / Revit / Meltflex style).
 * Zero decorative color fills, zero drop shadows, zero fake wood textures —
 * only crisp, restrained technical pen linework on white/dark drafting paper.
 */
export function ArchitecturalFixtures({
  plan,
  printLightMode = true,
}: ArchitecturalFixturesProps) {
  const isPaper = printLightMode;
  const stroke = isPaper ? "#52525B" : "#64748B";
  const fine = isPaper ? "#A1A1AA" : "#3E485B";
  const fill = isPaper ? "#FFFFFF" : "#12151C";
  const subtleFill = isPaper ? "#F8F9FA" : "#161A24";
  const labelCol = isPaper ? "#71717A" : "#64748B";

  const renderRoomFixtures = (room: Room) => {
    const b = getRoomBox(room);
    const pad = 3.2;

    if (room.type === "bathroom") {
      const isSouth = b.minY > plan.heightInches * 0.45;
      const showerH = b.height >= 98 ? 28 : 0;
      const showerY = isSouth ? b.maxY - pad - showerH : b.minY + pad;

      if (showerH > 0 && !isSouth) {
        return (
          <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>
            {/* Walk-in shower pan + inner rim + drain */}
            <rect x={b.minX + pad} y={showerY} width={b.width - pad * 2} height={showerH} />
            <rect
              x={b.minX + pad + 2.5}
              y={showerY + 2.5}
              width={b.width - pad * 2 - 5}
              height={showerH - 5}
              rx={2}
              stroke={fine}
              strokeWidth={0.45}
              fill="none"
            />
            <line x1={b.minX + pad + 2.5} y1={showerY + 2.5} x2={b.maxX - pad - 2.5} y2={showerY + showerH - 2.5} stroke={fine} strokeWidth={0.35} />
            <line x1={b.maxX - pad - 2.5} y1={showerY + 2.5} x2={b.minX + pad + 2.5} y2={showerY + showerH - 2.5} stroke={fine} strokeWidth={0.35} />
            <circle cx={b.cx} cy={showerY + showerH / 2} r={2.2} fill={fill} stroke={stroke} strokeWidth={0.55} />

            {/* West wall vanity counter + oval basin */}
            <rect x={b.minX + pad} y={showerY + showerH + 5} width={15} height={28} fill={subtleFill} />
            <ellipse cx={b.minX + pad + 8} cy={showerY + showerH + 19} rx={4.4} ry={7} fill={fill} />
            <circle cx={b.minX + pad + 8} cy={showerY + showerH + 19} r={1} stroke={fine} fill="none" />
            <line x1={b.minX + pad + 1.5} y1={showerY + showerH + 19} x2={b.minX + pad + 5} y2={showerY + showerH + 19} stroke={stroke} strokeWidth={0.75} />

            {/* West wall toilet */}
            <g transform={`translate(${b.minX + pad}, ${showerY + showerH + 45}) rotate(-90)`}>
              <rect x={-6.8} y={0} width={13.6} height={5.6} rx={1.2} />
              <path d="M -5 5.6 L -5.6 11.8 C -5.6 17.8, 5.6 17.8, 5.6 11.8 L 5 5.6 Z" />
              <path d="M -3.5 7.6 L -3.9 11.8 C -3.9 15.6, 3.9 15.6, 3.9 11.8 L 3.5 7.6 Z" fill="none" stroke={fine} strokeWidth={0.45} />
            </g>
          </g>
        );
      }

      // Compact commercial restroom
      const wallY = isSouth ? b.maxY - pad : b.minY + pad;
      const dir = isSouth ? -1 : 1;
      const vanityW = Math.min(26, Math.max(18, b.width - 24));
      const toiletX = b.minX + pad + 9.5;
      const vanityX = b.maxX - pad - vanityW;

      return (
        <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>
          <g transform={`translate(${toiletX}, ${wallY}) scale(1, ${dir})`}>
            <rect x={-6.8} y={0} width={13.6} height={5.8} rx={1.2} />
            <path d="M -5 5.8 L -5.6 12 C -5.6 18.2, 5.6 18.2, 5.6 12 L 5 5.8 Z" />
            <path d="M -3.5 7.8 L -3.9 12 C -3.9 15.8, 3.9 15.8, 3.9 12 L 3.5 7.8 Z" fill="none" stroke={fine} strokeWidth={0.45} />
          </g>
          {b.width >= 44 && (
            <g>
              <rect x={vanityX} y={isSouth ? wallY - 18 : wallY} width={vanityW} height={18} fill={subtleFill} />
              <ellipse cx={vanityX + vanityW / 2} cy={wallY + dir * 9} rx={Math.min(7, vanityW * 0.32)} ry={4.8} fill={fill} />
              <circle cx={vanityX + vanityW / 2} cy={wallY + dir * 9} r={1} stroke={fine} fill="none" />
            </g>
          )}
        </g>
      );
    }

    if (room.type === "corridor" && plan.occupancy === "residential") {
      return (
        <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.55} fill={fill}>
          <rect x={b.minX + pad} y={b.minY + pad} width={16} height={b.height - pad * 2} fill={subtleFill} />
          <line x1={b.minX + pad + 8} y1={b.minY + pad + 2} x2={b.minX + pad + 8} y2={b.maxY - pad - 2} stroke={fine} strokeDasharray="2.5 2" />
          <text
            x={b.minX + pad + 8}
            y={b.cy}
            textAnchor="middle"
            transform={`rotate(-90, ${b.minX + pad + 8}, ${b.cy})`}
            fill={labelCol}
            fontSize={4.2}
            fontFamily="var(--font-geist-mono), monospace"
            stroke="none"
          >
            LINEN
          </text>
        </g>
      );
    }

    if (room.type === "bedroom") {
      const bedW = Math.min(76, b.width * 0.52);
      const bedH = Math.min(58, b.height - 26);
      const bedX = b.minX + pad + 2;
      const bedY = b.cy - bedH / 2 + 2;
      const ns = 14;
      const closetH = Math.min(56, b.height - 36);
      const closetX = b.maxX - pad - 18;
      const closetY = b.maxY - pad - closetH - 2;

      return (
        <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>
          {/* Crisp architectural bed block */}
          <rect x={bedX} y={bedY} width={bedW} height={bedH} rx={1} />
          <line x1={bedX + 4} y1={bedY} x2={bedX + 4} y2={bedY + bedH} stroke={fine} />
          {/* Duvet double fold line */}
          <line x1={bedX + 21} y1={bedY} x2={bedX + 21} y2={bedY + bedH} stroke={stroke} strokeWidth={0.55} />
          <line x1={bedX + 24.5} y1={bedY} x2={bedX + 24.5} y2={bedY + bedH} stroke={fine} strokeWidth={0.45} />
          {/* Two pillows */}
          <rect x={bedX + 6.5} y={bedY + 4.5} width={11.5} height={bedH / 2 - 7} rx={2} />
          <rect x={bedX + 6.5} y={bedY + bedH / 2 + 2.5} width={11.5} height={bedH / 2 - 7} rx={2} />

          {/* Nightstands */}
          {bedY - ns - 2.5 > b.minY + pad && (
            <rect x={bedX} y={bedY - ns - 2.5} width={ns} height={ns} rx={0.5} />
          )}
          {bedY + bedH + ns + 2.5 < b.maxY - pad && (
            <rect x={bedX} y={bedY + bedH + 2.5} width={ns} height={ns} rx={0.5} />
          )}

          {/* Built-in Wardrobe Closet */}
          {b.width >= 118 && closetH >= 32 && (
            <g>
              <rect x={closetX} y={closetY} width={18} height={closetH} fill={subtleFill} />
              <line x1={closetX + 9} y1={closetY + 2} x2={closetX + 9} y2={closetY + closetH - 2} stroke={fine} strokeDasharray="3 2" />
              <text
                x={closetX + 9}
                y={closetY + closetH / 2}
                textAnchor="middle"
                transform={`rotate(-90, ${closetX + 9}, ${closetY + closetH / 2})`}
                fill={labelCol}
                fontSize={4.2}
                fontFamily="var(--font-geist-mono), monospace"
                stroke="none"
              >
                CLOSET
              </text>
            </g>
          )}
        </g>
      );
    }

    if (room.type === "kitchen") {
      const counterD = 24;
      const upperD = 11.5;
      const runH = Math.min(114, b.height - pad * 2);
      const x0 = b.maxX - pad - counterD;
      const y0 = b.minY + pad;
      const refW = 28;
      const refH = 24;

      const showIsland = b.width >= 102 && b.height >= 120;
      const islW = 48;
      const islD = 24;
      const islX = b.minX + 14;
      const islY = b.minY + 62;

      return (
        <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>
          {/* L-Countertop */}
          <path
            d={`M ${b.minX + pad} ${y0} H ${b.maxX - pad} V ${y0 + runH} H ${x0} V ${
              y0 + counterD
            } H ${b.minX + pad} Z`}
            fill={subtleFill}
          />
          {/* Dashed upper cabinet line */}
          <path
            d={`M ${b.minX + pad + refW + 2} ${y0 + upperD} H ${
              b.maxX - pad - upperD
            } V ${y0 + runH}`}
            fill="none"
            stroke={fine}
            strokeWidth={0.45}
            strokeDasharray="3.5 2.5"
          />

          {/* Refrigerator block */}
          <rect x={b.minX + pad} y={y0} width={refW} height={refH} fill={fill} />
          <line x1={b.minX + pad} y1={y0 + refH - 2.5} x2={b.minX + pad + refW} y2={y0 + refH - 2.5} stroke={fine} />
          <text
            x={b.minX + pad + refW / 2}
            y={y0 + refH / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fill={labelCol}
            fontSize={4.6}
            fontFamily="var(--font-geist-mono), monospace"
            stroke="none"
          >
            REF
          </text>

          {/* 4-Burner Range */}
          {b.width >= 76 && (
            <g transform={`translate(${b.minX + pad + refW + 12}, ${y0 + 1})`}>
              <rect x={0} y={0} width={28} height={22} fill={fill} />
              <line x1={0} y1={3.5} x2={28} y2={3.5} stroke={fine} />
              <circle cx={7.5} cy={9.5} r={3.1} fill="none" />
              <circle cx={20.5} cy={9.5} r={2.6} fill="none" />
              <circle cx={7.5} cy={17} r={2.4} fill="none" />
              <circle cx={20.5} cy={17} r={3.2} fill="none" />
            </g>
          )}

          {/* Double Sink */}
          {runH >= 68 && (
            <g>
              <rect x={x0 + 3.5} y={y0 + 38} width={16.5} height={28} rx={1.5} fill={fill} />
              <rect x={x0 + 5.2} y={y0 + 39.8} width={13} height={11} rx={1} stroke={fine} fill="none" />
              <rect x={x0 + 5.2} y={y0 + 53} width={13} height={11} rx={1} stroke={fine} fill="none" />
              <circle cx={x0 + 11.7} cy={y0 + 45.3} r={1.1} stroke={fine} fill="none" />
              <circle cx={x0 + 11.7} cy={y0 + 58.5} r={1.1} stroke={fine} fill="none" />
              <line x1={x0 + 21} y1={y0 + 52} x2={x0 + 15} y2={y0 + 52} stroke={stroke} strokeWidth={0.8} />
            </g>
          )}

          {/* Kitchen Island + 2 Stools */}
          {showIsland && (
            <g>
              <circle cx={islX + 14} cy={islY + islD + 4.5} r={5.5} fill={fill} />
              <circle cx={islX + 34} cy={islY + islD + 4.5} r={5.5} fill={fill} />
              <rect x={islX} y={islY} width={islW} height={islD} fill={subtleFill} />
            </g>
          )}
        </g>
      );
    }

    if (room.type === "living") {
      const sofaW = Math.min(82, Math.max(52, b.width - 44));
      const sofaD = 27;
      const sx = b.cx - sofaW / 2 - 8;
      const sy = b.minY + pad + 5;

      return (
        <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>
          {/* 3-Seat Sofa CAD Block */}
          <rect x={sx} y={sy} width={sofaW} height={sofaD} rx={1.5} />
          <rect x={sx} y={sy} width={sofaW} height={6.5} rx={1} fill={subtleFill} />
          <rect x={sx} y={sy} width={5.5} height={sofaD} rx={1} fill={subtleFill} />
          <rect x={sx + sofaW - 5.5} y={sy} width={5.5} height={sofaD} rx={1} fill={subtleFill} />
          <line x1={sx + 5.5 + (sofaW - 11) / 3} y1={sy + 6.5} x2={sx + 5.5 + (sofaW - 11) / 3} y2={sy + sofaD} stroke={fine} />
          <line x1={sx + 5.5 + ((sofaW - 11) * 2) / 3} y1={sy + 6.5} x2={sx + 5.5 + ((sofaW - 11) * 2) / 3} y2={sy + sofaD} stroke={fine} />

          {/* Accent Armchair */}
          {b.width >= 116 && (
            <g transform={`translate(${sx + sofaW + 16}, ${sy + 38}) rotate(-115)`}>
              <rect x={-9} y={-9} width={18} height={18} rx={2} />
              <rect x={-7} y={-4} width={14} height={11} rx={1} stroke={fine} fill="none" />
            </g>
          )}

          {/* Coffee Table */}
          <rect x={sx + sofaW * 0.16} y={sy + sofaD + 11} width={sofaW * 0.62} height={16} rx={1.5} />

          {/* Media Console + TV line */}
          {b.height >= 96 && (
            <g>
              <rect x={sx + 10} y={b.maxY - pad - 11} width={Math.min(58, sofaW - 16)} height={10} fill={subtleFill} />
              <line
                x1={sx + 18}
                y1={b.maxY - pad - 2.2}
                x2={sx + 18 + Math.min(42, sofaW - 32)}
                y2={b.maxY - pad - 2.2}
                stroke={stroke}
                strokeWidth={1.3}
              />
            </g>
          )}
        </g>
      );
    }

    if (room.type === "dining") {
      if (plan.occupancy === "commercial") {
        const barX = b.maxX - 42;
        const barY = b.minY + 30;
        const barH = Math.min(156, b.height - 72);
        return (
          <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>
            <rect x={barX} y={barY} width={32} height={barH} fill={subtleFill} />
            <line x1={barX + 11} y1={barY} x2={barX + 11} y2={barY + barH} stroke={fine} />
            {[0.14, 0.32, 0.5, 0.68, 0.86].map((f, idx) => (
              <circle key={idx} cx={barX - 10} cy={barY + barH * f} r={5.2} />
            ))}
            {[
              { x: b.minX + 68, y: b.minY + 66 },
              { x: b.minX + 148, y: b.minY + 66 },
              { x: b.minX + 68, y: b.maxY - 68 },
              { x: b.minX + 148, y: b.maxY - 68 },
            ].map((t, i) => (
              <g key={i}>
                <CadChair x={t.x - 19} y={t.y} angle={-90} stroke={stroke} fill={fill} />
                <CadChair x={t.x + 19} y={t.y} angle={90} stroke={stroke} fill={fill} />
                <CadChair x={t.x} y={t.y - 19} angle={0} stroke={stroke} fill={fill} />
                <CadChair x={t.x} y={t.y + 19} angle={180} stroke={stroke} fill={fill} />
                <circle cx={t.x} cy={t.y} r={14.5} />
              </g>
            ))}
          </g>
        );
      }

      const tx = b.minX + 64;
      const ty = b.maxY - 52;
      return (
        <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>
          <CadChair x={tx - 16} y={ty - 19} angle={0} stroke={stroke} fill={fill} />
          <CadChair x={tx + 16} y={ty - 19} angle={0} stroke={stroke} fill={fill} />
          <CadChair x={tx - 16} y={ty + 19} angle={180} stroke={stroke} fill={fill} />
          <CadChair x={tx + 16} y={ty + 19} angle={180} stroke={stroke} fill={fill} />
          <CadChair x={tx - 36} y={ty} angle={-90} stroke={stroke} fill={fill} />
          <CadChair x={tx + 36} y={ty} angle={90} stroke={stroke} fill={fill} />
          <rect x={tx - 31} y={ty - 16} width={62} height={32} rx={1.5} />
        </g>
      );
    }

    if (room.type === "office") {
      if (room.name.toLowerCase().includes("conference")) {
        const tw = Math.min(90, b.width - 52);
        const th = Math.min(34, b.height - 54);
        const cx = b.cx + 12;
        const cy = b.cy - 4;
        return (
          <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>
            {[-0.32, 0, 0.32].map((f, i) => (
              <React.Fragment key={i}>
                <CadChair x={cx + tw * f} y={cy - th / 2 - 7} angle={0} stroke={stroke} fill={fill} />
                <CadChair x={cx + tw * f} y={cy + th / 2 + 7} angle={180} stroke={stroke} fill={fill} />
              </React.Fragment>
            ))}
            <rect x={cx - tw / 2} y={cy - th / 2} width={tw} height={th} rx={8} />
          </g>
        );
      }

      if (b.width >= 210 && b.height >= 140) {
        const cols = b.width >= 260 ? 2 : 1;
        const rows = b.height >= 240 ? 3 : 2;
        const benches: React.ReactNode[] = [];
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const dx = b.minX + 42 + c * 108;
            const dy = b.minY + 38 + r * 86;
            if (dx + 72 < b.maxX - 14 && dy + 28 < b.maxY - 14) {
              benches.push(
                <g key={`${r}-${c}`}>
                  <CadChair x={dx + 18} y={dy + 31} angle={180} stroke={stroke} fill={fill} />
                  <CadChair x={dx + 54} y={dy + 31} angle={180} stroke={stroke} fill={fill} />
                  <rect x={dx} y={dy} width={72} height={24} />
                  <line x1={dx + 10} y1={dy + 5} x2={dx + 26} y2={dy + 5} stroke={fine} strokeWidth={1.1} />
                  <line x1={dx + 46} y1={dy + 5} x2={dx + 62} y2={dy + 5} stroke={fine} strokeWidth={1.1} />
                </g>
              );
            }
          }
        }
        return <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>{benches}</g>;
      }

      const dw = Math.min(58, b.width - 36);
      const dx = b.cx - dw / 2;
      const dy = b.minY + 26;
      return (
        <g key={`fix-${room.id}`} stroke={stroke} strokeWidth={0.6} fill={fill}>
          <CadChair x={b.cx} y={dy - 8} angle={0} stroke={stroke} fill={fill} />
          <rect x={dx} y={dy} width={dw} height={22} />
          <line x1={b.cx - 10} y1={dy + 5.5} x2={b.cx + 10} y2={dy + 5.5} stroke={fine} strokeWidth={1.1} />
        </g>
      );
    }

    return null;
  };

  return <g className="pointer-events-none">{plan.rooms.map(renderRoomFixtures)}</g>;
}
