import { generateText, Output } from "ai";
import { getMetaProviderOptions, getModel } from "@/lib/ai/model";
import { ParsedPlanSchema } from "@/lib/ai/schemas";
import type { FloorPlan } from "@/lib/types";

export const maxDuration = 120;

function buildCalibratedDemoPlan(
  planName: string,
  occupancy: "residential" | "commercial",
  widthInches: number,
  heightInches: number
): FloorPlan {
  const w = Math.max(240, Math.min(640, Math.round(widthInches / 6) * 6));
  const h = Math.max(192, Math.min(420, Math.round(heightInches / 6) * 6));
  const bathW = 54;
  const bathH = Math.round(h * 0.42);
  const corrH = occupancy === "commercial" ? 38 : 32;
  const corrY2 = bathH + corrH;
  const splitX = Math.round(w * 0.52);

  return {
    id: `imported-${Date.now()}`,
    name: planName || "Imported Blueprint",
    subtitle: `${Math.round((w * h) / 144)} sq ft · ${Math.round(w / 12)}' × ${Math.round(h / 12)}' · Scale-Calibrated Import`,
    occupancy,
    widthInches: w,
    heightInches: h,
    walls: [
      { id: "w-imp-n", start: { x: 0, y: 0 }, end: { x: w, y: 0 }, thickness: 6, isExterior: true, locked: true, label: "North Exterior" },
      { id: "w-imp-e", start: { x: w, y: 0 }, end: { x: w, y: h }, thickness: 6, isExterior: true, locked: true, label: "East Exterior" },
      { id: "w-imp-s", start: { x: w, y: h }, end: { x: 0, y: h }, thickness: 6, isExterior: true, locked: true, label: "South Exterior" },
      { id: "w-imp-w", start: { x: 0, y: h }, end: { x: 0, y: 0 }, thickness: 6, isExterior: true, locked: true, label: "West Exterior" },
      { id: "w-imp-bath-e", start: { x: bathW, y: 0 }, end: { x: bathW, y: bathH }, thickness: 4, label: "Restroom East Partition" },
      { id: "w-imp-bath-s", start: { x: 0, y: bathH }, end: { x: bathW, y: bathH }, thickness: 4, label: "Restroom South Wall" },
      { id: "w-imp-hall-n", start: { x: bathW, y: bathH }, end: { x: splitX, y: bathH }, thickness: 4, label: "Corridor North Wall" },
      { id: "w-imp-hall-s", start: { x: 0, y: corrY2 }, end: { x: splitX, y: corrY2 }, thickness: 4, label: "Corridor South Wall" },
      { id: "w-imp-bed-e", start: { x: splitX, y: corrY2 }, end: { x: splitX, y: h }, thickness: 4, label: "Suite Divider Wall" },
    ],
    doors: [
      { id: "d-imp-bath", wallId: "w-imp-bath-s", offset: 12, width: 28, type: "hinged", swingSide: -1, label: "Restroom Door" },
      { id: "d-imp-suite", wallId: "w-imp-hall-s", offset: Math.max(16, splitX - 54), width: 34, type: "hinged", swingSide: 1, label: occupancy === "commercial" ? "Office Door" : "Bedroom Door" },
      { id: "d-imp-exit", wallId: "w-imp-e", offset: Math.round(h * 0.65), width: 36, type: "hinged", swingSide: 1, isExit: true, label: "Primary Exit" },
    ],
    rooms: [
      {
        id: "r-imp-bath",
        name: occupancy === "commercial" ? "Restroom" : "Bathroom",
        type: "bathroom",
        polygon: [
          { x: 0, y: 0 },
          { x: bathW, y: 0 },
          { x: bathW, y: bathH },
          { x: 0, y: bathH },
        ],
      },
      {
        id: "r-imp-corr",
        name: "Hallway",
        type: "corridor",
        polygon: [
          { x: 0, y: bathH },
          { x: splitX, y: bathH },
          { x: splitX, y: corrY2 },
          { x: 0, y: corrY2 },
        ],
      },
      {
        id: "r-imp-suite",
        name: occupancy === "commercial" ? "Private Office" : "Bedroom",
        type: occupancy === "commercial" ? "office" : "bedroom",
        hasEgressWindow: false,
        polygon: [
          { x: 0, y: corrY2 },
          { x: splitX, y: corrY2 },
          { x: splitX, y: h },
          { x: 0, y: h },
        ],
      },
      {
        id: "r-imp-main",
        name: occupancy === "commercial" ? "Main Studio" : "Living & Kitchen",
        type: "living",
        polygon: [
          { x: bathW, y: 0 },
          { x: w, y: 0 },
          { x: w, y: h },
          { x: splitX, y: h },
          { x: splitX, y: bathH },
          { x: bathW, y: bathH },
        ],
      },
    ],
  };
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      imageDataUrl?: string;
      planName?: string;
      occupancy?: "residential" | "commercial";
      pixelLength: number;
      realInches: number;
      imageWidthPx: number;
      imageHeightPx: number;
    };

    if (!body.pixelLength || !body.realInches) {
      return Response.json(
        { error: "Scale calibration line (pixelLength and realInches) is required." },
        { status: 400 }
      );
    }

    const inchesPerPixel = body.realInches / body.pixelLength;
    // Account for ~25% exterior sheet margins when estimating footprint from full canvas dimensions
    const estWidthInches = Math.round((body.imageWidthPx || 800) * inchesPerPixel * 0.72);
    const estHeightInches = Math.round((body.imageHeightPx || 600) * inchesPerPixel * 0.72);
    const occupancy = body.occupancy ?? "residential";

    const model = getModel();
    if (!model || !body.imageDataUrl) {
      const plan = buildCalibratedDemoPlan(
        body.planName ?? "Imported Floor Plan",
        occupancy,
        estWidthInches,
        estHeightInches
      );
      return Response.json({
        plan,
        confidenceNote: `Calibrated at ${inchesPerPixel.toFixed(3)}"/px (${Math.round(plan.widthInches / 12)}' × ${Math.round(plan.heightInches / 12)}').`,
        demoMode: true,
      });
    }

    try {
      const providerOptions = getMetaProviderOptions();
      // Parse data URL into raw base64 + mediaType for AI SDK v6 file parts
      const dataUrlMatch = body.imageDataUrl.match(/^data:([^;]+);base64,(.+)$/);
      const mediaType = dataUrlMatch?.[1] ?? "image/png";
      const imageData = dataUrlMatch?.[2] ?? body.imageDataUrl;

      const { output } = await generateText({
        model,
        output: Output.object({ schema: ParsedPlanSchema }),
        ...(providerOptions ? { providerOptions } : {}),
        maxOutputTokens: 8192,
        abortSignal: AbortSignal.timeout(90000),
        system: `You are an architectural computer-vision CAD vectorizer.
Convert the uploaded floor plan image into an accurate orthogonal FloorPlan JSON in INCHES (1 unit = 1 inch) using the user-calibrated scale (${inchesPerPixel.toFixed(4)} inches per pixel) AND any visible exterior dimension strings printed on the drawing (e.g. 28'-0" = 336", 20'-0" = 240").
Rules:
- Measure ONLY the building footprint itself — ignore white page margins and dimension callouts outside the exterior walls.
- Place the building's top-left exterior corner at (0, 0) and bottom-right at (widthInches, heightInches).
- Include the 4 exterior perimeter walls (isExterior: true, locked: true, thickness: 6) and every interior partition wall (isExterior: false, locked: false, thickness: 4) matching the rooms visible in the drawing.
- Include every door visible in the drawing with its exact wallId, offset in inches from wall.start, nominal width in inches (typically 28–36), type ("hinged" | "pocket" | "sliding" | "double"), and swingSide (1 or -1). Mark the exterior entry/exit door with isExit: true.
- Include every labelled room with a closed orthogonal polygon matching the wall coordinates and accurate room type ("bathroom" | "bedroom" | "kitchen" | "corridor" | "living" | "dining" | "office" | "utility"). Set hasEgressWindow: true only for bedrooms that clearly have an exterior window.`,
        messages: [
          {
            role: "user",
            content: [
              {
                type: "text",
                text: `Vectorize this ${occupancy} floor plan named "${body.planName || "Imported Plan"}". Reference calibration line drawn by user: ${body.pixelLength.toFixed(1)}px = ${body.realInches}" (${inchesPerPixel.toFixed(4)}"/px). Full image canvas (including margins) is ${body.imageWidthPx || 800}×${body.imageHeightPx || 600}px.`,
              },
              {
                type: "file",
                data: imageData,
                mediaType,
              },
            ],
          },
        ],
      });

      if (
        !output?.plan?.walls?.length ||
        !output?.plan?.rooms?.length ||
        !output?.plan?.doors?.length
      ) {
        throw new Error("Incomplete vectorized geometry");
      }

      const normalizedPlan: FloorPlan = {
        id: output.plan.id || `imported-${Date.now()}`,
        name: body.planName || output.plan.name || "Imported Floor Plan",
        subtitle:
          output.plan.subtitle ??
          `${Math.round((output.plan.widthInches * output.plan.heightInches) / 144)} sq ft · ${Math.round(output.plan.widthInches / 12)}' × ${Math.round(output.plan.heightInches / 12)}' · AI Vectorized`,
        occupancy: output.plan.occupancy,
        widthInches: Math.round(output.plan.widthInches),
        heightInches: Math.round(output.plan.heightInches),
        walls: output.plan.walls.map((w) => ({
          id: w.id,
          start: w.start,
          end: w.end,
          thickness: w.thickness,
          isExterior: w.isExterior ?? undefined,
          locked: w.locked ?? undefined,
          label: w.label ?? undefined,
        })),
        doors: output.plan.doors.map((d) => ({
          id: d.id,
          wallId: d.wallId,
          offset: d.offset,
          width: d.width,
          type: d.type,
          swingSide: d.swingSide < 0 ? -1 : 1,
          isExit: d.isExit ?? undefined,
          label: d.label ?? undefined,
        })),
        rooms: output.plan.rooms.map((r) => ({
          id: r.id,
          name: r.name,
          type: r.type,
          polygon: r.polygon,
          hasEgressWindow: r.hasEgressWindow ?? undefined,
        })),
      };

      return Response.json({
        plan: normalizedPlan,
        confidenceNote: output.confidenceNote,
        demoMode: false,
      });
    } catch (visionError) {
      console.warn(
        "[parse-image] Vision provider fallback:",
        visionError instanceof Error ? visionError.message : visionError
      );
      const fallbackPlan = buildCalibratedDemoPlan(
        body.planName ?? "Imported Floor Plan",
        occupancy,
        estWidthInches,
        estHeightInches
      );
      return Response.json({
        plan: fallbackPlan,
        confidenceNote: `Calibrated at ${inchesPerPixel.toFixed(3)}"/px (${Math.round(fallbackPlan.widthInches / 12)}' × ${Math.round(fallbackPlan.heightInches / 12)}').`,
        demoMode: true,
      });
    }
  } catch (error) {
    console.error("[parse-image] error:", error);
    return Response.json(
      { error: "Failed to parse floor plan image." },
      { status: 500 }
    );
  }
}
