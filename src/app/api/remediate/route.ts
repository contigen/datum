import { generateText, Output } from 'ai'
import { getMetaProviderOptions, getModel } from '@/lib/ai/model'
import { flatPatchToPlanPatch, RemediationSchema } from '@/lib/ai/schemas'
import type { FloorPlan, RemediationOption, Violation } from '@/lib/types'
import { pointToSegmentDistance, polygonCentroid } from '@/lib/geometry/utils'

function buildDeterministicRemediations(
  plan: FloorPlan,
  violation: Violation,
): RemediationOption[] {
  const options: RemediationOption[] = []

  if (violation.category === 'ada') {
    const room = plan.rooms.find(r => r.id === violation.entityId)
    const deficit = Math.max(
      2,
      Math.ceil(violation.requiredValue - violation.measuredValue),
    )
    const moveDist = deficit + 2

    if (violation.suggestedPatch?.type === 'move_wall') {
      const wallId = violation.suggestedPatch.wallId
      const wall = plan.walls.find(w => w.id === wallId)
      const wallName = wall?.label ?? 'adjacent interior partition'
      options.push({
        id: `rem-ada-shift-${violation.entityId}`,
        title: `Shift ${wallName} by ${moveDist}"`,
        estimatedCost: '$1,850 – $2,900',
        rationale: `Relocating the non-load-bearing ${wallName} increases clear interior span to ${(violation.measuredValue + moveDist).toFixed(0)}" Ø, exceeding ${violation.code} (${violation.requiredValue}" Ø) without touching plumbing stacks.`,
        impactSummary: `Moves wall ${violation.suggestedPatch.wallId} by (${violation.suggestedPatch.dx > 0 ? '+' : ''}${violation.suggestedPatch.dx}", ${violation.suggestedPatch.dy > 0 ? '+' : ''}${violation.suggestedPatch.dy}").`,
        autoApplyPatch: violation.suggestedPatch,
      })

      options.push({
        id: `rem-ada-tight-${violation.entityId}`,
        title: `Exact-Tolerance Partition Bump (${deficit}")`,
        estimatedCost: '$1,500 – $2,300',
        rationale: `Minimum-demolition shift of exactly ${deficit}" to hit the ${violation.requiredValue}" Ø turning threshold while preserving maximum floor area in the adjacent room.`,
        impactSummary: `Moves wall ${violation.suggestedPatch.wallId} by exact ${deficit}" deficit.`,
        autoApplyPatch: {
          type: 'move_wall',
          wallId: violation.suggestedPatch.wallId,
          dx:
            violation.suggestedPatch.dx !== 0
              ? Math.sign(violation.suggestedPatch.dx) * deficit
              : 0,
          dy:
            violation.suggestedPatch.dy !== 0
              ? Math.sign(violation.suggestedPatch.dy) * deficit
              : 0,
        },
      })
    } else if (room) {
      const center = polygonCentroid(room.polygon)
      const candidate = plan.walls.find(w => !w.isExterior && !w.locked)
      if (candidate) {
        const isVert =
          Math.abs(candidate.end.x - candidate.start.x) <
          Math.abs(candidate.end.y - candidate.start.y)
        const dir = isVert
          ? candidate.start.x >= center.x
            ? 1
            : -1
          : candidate.start.y >= center.y
            ? 1
            : -1
        options.push({
          id: `rem-ada-fallback`,
          title: `Expand ${room.name} Partition by ${moveDist}"`,
          estimatedCost: '$1,900 – $3,100',
          rationale: `Widens ${room.name} clear interior to satisfy ${violation.code}.`,
          impactSummary: `Relocates ${candidate.label ?? candidate.id} by ${moveDist}".`,
          autoApplyPatch: {
            type: 'move_wall',
            wallId: candidate.id,
            dx: isVert ? dir * moveDist : 0,
            dy: isVert ? 0 : dir * moveDist,
          },
        })
      }
    }
  } else if (violation.category === 'door') {
    const door = plan.doors.find(d => d.id === violation.entityId)
    if (door) {
      const isSwingIssue = violation.geometry.type === 'arc'
      if (isSwingIssue) {
        options.push({
          id: `rem-door-pocket-${door.id}`,
          title: `Convert ${door.label ?? door.id} to Pocket Door`,
          estimatedCost: '$650 – $1,150',
          rationale: `Eliminates the 90° swing-arc collision completely while gaining +1" of clear opening width (${door.width - 1}" clear) with zero partition demolition.`,
          impactSummary: `Changes door ${door.id} from hinged to pocket.`,
          autoApplyPatch: {
            type: 'update_door',
            doorId: door.id,
            patch: { type: 'pocket' },
          },
        })
        options.push({
          id: `rem-door-flip-${door.id}`,
          title: `Reverse Hinge Swing Direction`,
          estimatedCost: '$280 – $480',
          rationale: `Re-hanging the door frame to swing to the opposite clear side removes the partition collision at lowest material cost.`,
          impactSummary: `Flips swingSide on door ${door.id} to ${door.swingSide === 1 ? -1 : 1}.`,
          autoApplyPatch: {
            type: 'update_door',
            doorId: door.id,
            patch: { swingSide: door.swingSide === 1 ? -1 : 1 },
          },
        })
      } else {
        const reqHinged = Math.ceil(violation.requiredValue + 2)
        const reqPocket = Math.ceil(violation.requiredValue + 1)
        options.push({
          id: `rem-door-widen-${door.id}`,
          title: `Reframe to ${reqHinged}" Hinged Door`,
          estimatedCost: '$550 – $950',
          rationale: `Widening the rough opening to a standard ${reqHinged}" slab delivers ${reqHinged - 2}" net clear opening, meeting ${violation.code} (${violation.requiredValue}" min).`,
          impactSummary: `Widens ${door.label ?? door.id} from ${door.width}" to ${reqHinged}".`,
          autoApplyPatch: {
            type: 'update_door',
            doorId: door.id,
            patch: { width: reqHinged, type: 'hinged' },
          },
        })
        options.push({
          id: `rem-door-pocket-widen-${door.id}`,
          title: `Install ${reqPocket}" Pocket Door`,
          estimatedCost: '$780 – $1,250',
          rationale: `A ${reqPocket}" pocket door requires 1" less rough-opening framing than a hinged slab while providing ${reqPocket - 1}" clear width and zero swing intrusion.`,
          impactSummary: `Updates ${door.label ?? door.id} to ${reqPocket}" pocket door.`,
          autoApplyPatch: {
            type: 'update_door',
            doorId: door.id,
            patch: { width: reqPocket, type: 'pocket' },
          },
        })
      }
    }
  } else if (violation.category === 'corridor') {
    const deficit = Math.max(
      2,
      Math.ceil(violation.requiredValue - violation.measuredValue),
    )
    const room = plan.rooms.find(r => r.id === violation.entityId)
    const patch = violation.suggestedPatch

    if (patch?.type === 'move_wall') {
      const wall = plan.walls.find(w => w.id === patch.wallId)
      const wallLabel = wall?.label ?? patch.wallId
      options.push({
        id: `rem-corr-shift-${violation.entityId}`,
        title: `Shift ${wallLabel} by ${deficit + 2}"`,
        estimatedCost: '$2,100 – $3,400',
        rationale: `Relocating ${wallLabel} widens ${room?.name ?? 'corridor'} from ${violation.measuredValue}" to ${(violation.measuredValue + deficit + 2).toFixed(0)}" clear, comfortably satisfying ${violation.code} (${violation.requiredValue}" min).`,
        impactSummary: `Moves ${wallLabel} by ${deficit + 2}" perpendicular.`,
        autoApplyPatch: patch,
      })
      options.push({
        id: `rem-corr-exact-${violation.entityId}`,
        title: `Minimum ${deficit}" Corridor Widening`,
        estimatedCost: '$1,800 – $2,950',
        rationale: `Exact-code partition offset of ${deficit}" to reach ${violation.requiredValue}" clear width while minimizing footprint loss in adjacent rooms.`,
        impactSummary: `Moves ${wallLabel} by exact ${deficit}".`,
        autoApplyPatch: {
          type: 'move_wall',
          wallId: patch.wallId,
          dx: patch.dx !== 0 ? Math.sign(patch.dx) * deficit : 0,
          dy: patch.dy !== 0 ? Math.sign(patch.dy) * deficit : 0,
        },
      })
    } else if (room) {
      // Find any interior wall bordering the corridor
      const borderWall = plan.walls.find(w => {
        if (w.isExterior || w.locked) return false
        const mid = {
          x: (w.start.x + w.end.x) / 2,
          y: (w.start.y + w.end.y) / 2,
        }
        return room.polygon.some(
          (_, i) =>
            pointToSegmentDistance(
              mid,
              room.polygon[i],
              room.polygon[(i + 1) % room.polygon.length],
            ) <= 2.5,
        )
      })
      if (borderWall) {
        options.push({
          id: `rem-corr-border`,
          title: `Widen ${room.name} by ${deficit + 2}"`,
          estimatedCost: '$2,000 – $3,200',
          rationale: `Offsets corridor partition wall to satisfy ${violation.code}.`,
          impactSummary: `Moves ${borderWall.label ?? borderWall.id} by ${deficit + 2}".`,
          autoApplyPatch: {
            type: 'move_wall',
            wallId: borderWall.id,
            dx: 0,
            dy: deficit + 2,
          },
        })
      }
    }
  } else if (violation.category === 'egress' && violation.unit === 'bool') {
    options.push({
      id: `rem-egress-win-${violation.entityId}`,
      title: `Add IRC-Compliant Casement Egress Window`,
      estimatedCost: '$1,400 – $2,450',
      rationale: `Installing a 30" × 48" side-hinged casement window (≥ 5.7 sq ft net clear opening, sill ≤ 44" AFF) on the exterior wall fully resolves ${violation.code}.`,
      impactSummary: `Marks ${violation.entityName} with compliant operable egress window.`,
      autoApplyPatch: {
        type: 'toggle_egress_window',
        roomId: violation.entityId,
        hasEgressWindow: true,
      },
    })
  }

  return options
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      plan: FloorPlan
      violation: Violation
    }

    if (!body.plan || !body.violation) {
      return Response.json(
        { error: 'Missing plan or violation payload.' },
        { status: 400 },
      )
    }

    const model = getModel()
    if (!model) {
      const options = buildDeterministicRemediations(body.plan, body.violation)
      return Response.json({
        violationId: body.violation.id,
        options,
        demoMode: true,
      })
    }

    const unlockedWalls = body.plan.walls
      .filter(w => !w.isExterior && !w.locked)
      .map(w => ({
        id: w.id,
        label: w.label,
        start: w.start,
        end: w.end,
      }))

    const doors = body.plan.doors.map(d => ({
      id: d.id,
      label: d.label,
      wallId: d.wallId,
      width: d.width,
      type: d.type,
      swingSide: d.swingSide,
    }))

    const providerOptions = getMetaProviderOptions()
    const { output } = await generateText({
      model,
      output: Output.object({ schema: RemediationSchema }),
      ...(providerOptions ? { providerOptions } : {}),
      abortSignal: AbortSignal.timeout(28000),
      system: `You are a licensed architect & code-compliance engineer.
Given a specific floor-plan code violation and the exact wall/door/room IDs, return 2 ranked minimum-cost remediation options.
CRITICAL RULES:
- Every autoApplyPatch MUST reference real IDs from the provided plan.
- Set unused nullable fields in autoApplyPatch to null.
- Never move exterior/locked walls.
- For move_wall: set wallId, dx (for vertical walls) or dy (for horizontal walls; set the other axis to 0).
- For update_door: set doorId and doorWidth / doorType / swingSide (1 or -1). Clear width = width - 2 for hinged, width - 1 for pocket/sliding.
- For toggle_egress_window: set roomId and hasEgressWindow: true.
- Rank cheapest / least-demolition option first.`,
      prompt: JSON.stringify({
        violation: {
          code: body.violation.code,
          title: body.violation.title,
          category: body.violation.category,
          entityId: body.violation.entityId,
          measuredValue: body.violation.measuredValue,
          requiredValue: body.violation.requiredValue,
          unit: body.violation.unit,
          message: body.violation.message,
        },
        unlockedWalls,
        doors,
        rooms: body.plan.rooms.map(r => ({
          id: r.id,
          name: r.name,
          type: r.type,
          hasEgressWindow: r.hasEgressWindow,
        })),
      }),
    })

    const convertedOptions: RemediationOption[] = output.options
      .map(opt => {
        const parsedPatch = flatPatchToPlanPatch(opt.autoApplyPatch)
        if (!parsedPatch) return null
        return {
          id: opt.id,
          title: opt.title,
          estimatedCost: opt.estimatedCost,
          rationale: opt.rationale,
          impactSummary: opt.impactSummary,
          autoApplyPatch: parsedPatch,
        }
      })
      .filter((x): x is RemediationOption => x !== null)

    return Response.json({
      violationId: body.violation.id,
      options:
        convertedOptions.length > 0
          ? convertedOptions
          : buildDeterministicRemediations(body.plan, body.violation),
      demoMode: false,
    })
  } catch (error) {
    console.error('[remediate] error:', error)
    return Response.json(
      { error: 'Failed to generate remediations.' },
      { status: 500 },
    )
  }
}
