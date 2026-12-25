import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  stepCountIs,
  streamText,
  tool,
  type UIMessage,
} from 'ai'
import { z } from 'zod'
import { getMetaProviderOptions, getModel } from '@/lib/ai/model'
import {
  CompiledRuleItemSchema,
  ProposePatchesToolInputSchema,
} from '@/lib/ai/schemas'
import { runDeterministicAudit } from '@/lib/geometry/engine'
import type { CodeRule, FloorPlan, PlanPatch } from '@/lib/types'

function extractLatestUserText(messages: UIMessage[]): string {
  for (let i = messages.length - 1; i >= 0; i--) {
    const msg = messages[i]
    if (msg.role !== 'user') continue
    const textParts = msg.parts
      ?.filter((p): p is { type: 'text'; text: string } => p.type === 'text')
      .map(p => p.text)
      .join(' ')
    if (textParts) return textParts
  }
  return ''
}

function buildDemoCopilotResponse(
  userPrompt: string,
  plan: FloorPlan,
  rules: CodeRule[],
): Response {
  const report = runDeterministicAudit(plan, rules)
  const lower = userPrompt.toLowerCase()

  // Check if user wants to add / check a custom numeric code rule (e.g. "42" hallway rule")
  const wantsCustomRule =
    /(?:add|check|enforce|compile|apply).*(?:rule|ordinance|code|hallway|corridor|circle|door)/i.test(
      lower,
    ) && /\d{2,3}/.test(lower)

  const stream = createUIMessageStream({
    execute: async ({ writer }) => {
      const textId = `demo-text-${Date.now()}`
      writer.write({ type: 'start' })
      writer.write({ type: 'start-step' })

      // Always invoke get_audit_summary first so the user sees live deterministic telemetry
      const summaryCallId = `call-audit-${Date.now()}`
      const summaryOutput = {
        planName: plan.name,
        occupancy: plan.occupancy,
        score: report.score,
        criticalCount: report.criticalCount,
        warningCount: report.warningCount,
        computeTimeMs: report.computeTimeMs,
        violations: report.violations.map(v => ({
          id: v.id,
          code: v.code,
          title: v.title,
          severity: v.severity,
          measured: `${v.measuredValue}${v.unit === 'bool' ? '' : v.unit}`,
          required: `${v.requiredValue}${v.unit === 'bool' ? '' : v.unit}`,
        })),
      }

      writer.write({
        type: 'tool-input-available',
        toolCallId: summaryCallId,
        toolName: 'get_audit_summary',
        input: {},
      })
      writer.write({
        type: 'tool-output-available',
        toolCallId: summaryCallId,
        output: summaryOutput,
      })

      let prose = ''

      if (wantsCustomRule) {
        const numMatch = userPrompt.match(/(\d{2,3})/)
        const threshold = numMatch ? Number(numMatch[1]) : 42
        const isDoor = /door/i.test(lower)
        const isCircle = /circle|turning|bath|restroom|ada/i.test(lower)

        const newRule: CodeRule = isDoor
          ? {
              id: `copilot-door-${threshold}`,
              code: 'LOCAL §404.2',
              title: `${threshold}" Min Door Clear Opening`,
              category: 'door',
              thresholdInches: threshold,
              appliesTo: ['all_doors'],
              severity: 'critical',
              description: `Custom rule added via Architect Copilot requiring ${threshold}" minimum door clear width.`,
              source: 'ai_compiled',
              enabled: true,
            }
          : isCircle
            ? {
                id: `copilot-ada-${threshold}`,
                code: 'LOCAL §304.3',
                title: `${threshold}" Wheelchair Turning Circle`,
                category: 'ada',
                thresholdInches: threshold,
                appliesTo: ['bathroom'],
                severity: 'critical',
                description: `Custom rule added via Architect Copilot requiring ${threshold}" turning diameter.`,
                source: 'ai_compiled',
                enabled: true,
              }
            : {
                id: `copilot-corridor-${threshold}`,
                code: 'LOCAL §1020.2',
                title: `${threshold}" Min Hallway Width`,
                category: 'corridor',
                thresholdInches: threshold,
                appliesTo: ['corridor'],
                severity: 'critical',
                description: `Custom rule added via Architect Copilot requiring ${threshold}" minimum corridor clearance.`,
                source: 'ai_compiled',
                enabled: true,
              }

        const ruleCallId = `call-rule-${Date.now()}`
        writer.write({
          type: 'tool-input-available',
          toolCallId: ruleCallId,
          toolName: 'compile_and_add_rule',
          input: newRule,
        })
        writer.write({
          type: 'tool-output-available',
          toolCallId: ruleCallId,
          output: { added: true, rule: newRule },
        })

        prose = `I've compiled **${newRule.title}** (\`${newRule.code}\`) into an executable geometric rule. Click **Add Rule to Audit** on the card above to immediately evaluate **${plan.name}** against the ${threshold}" threshold.`
      } else if (report.violations.length === 0) {
        prose = `**${plan.name}** is already **100% compliant** across all ${report.totalChecks} active deterministic checks (0 critical, 0 warnings). Ready to export your Permit Pre-Flight Audit Report.`
      } else {
        // Build multi-step deterministic patch plan for every active violation
        const proposedSteps: Array<{ label: string; patch: PlanPatch }> = []
        for (const v of report.violations) {
          if (!v.suggestedPatch) continue
          if (v.suggestedPatch.type === 'move_wall') {
            const wallId = v.suggestedPatch.wallId
            const wall = plan.walls.find(w => w.id === wallId)
            const delta = Math.abs(v.suggestedPatch.dx || v.suggestedPatch.dy)
            const dir =
              v.suggestedPatch.dx > 0
                ? 'east'
                : v.suggestedPatch.dx < 0
                  ? 'west'
                  : v.suggestedPatch.dy > 0
                    ? 'south'
                    : 'north'
            proposedSteps.push({
              label: `Shift ${wall?.label ?? v.suggestedPatch.wallId} ${delta}" ${dir} (${v.code})`,
              patch: v.suggestedPatch,
            })
          } else if (v.suggestedPatch.type === 'update_door') {
            const door = plan.doors.find(
              d => d.id === (v.suggestedPatch as { doorId: string }).doorId,
            )
            const p = v.suggestedPatch.patch
            const detail =
              p.type === 'pocket'
                ? 'convert to pocket door'
                : p.width
                  ? `widen to ${p.width}" nominal`
                  : 'reverse swing direction'
            proposedSteps.push({
              label: `${door?.label ?? v.entityName}: ${detail} (${v.code})`,
              patch: v.suggestedPatch,
            })
          } else if (v.suggestedPatch.type === 'toggle_egress_window') {
            proposedSteps.push({
              label: `${v.entityName}: add operable egress window (${v.code})`,
              patch: v.suggestedPatch,
            })
          }
        }

        if (proposedSteps.length > 0) {
          const lowCost = proposedSteps.length * 1150
          const highCost = proposedSteps.length * 1950
          const patchCallId = `call-patch-${Date.now()}`
          const patchPayload = {
            summary: `Resolve all ${proposedSteps.length} active compliance violations on ${plan.name} with minimal non-structural partition shifts and hardware updates.`,
            estimatedTotalCost: `$${lowCost.toLocaleString()} – $${highCost.toLocaleString()}`,
            patches: proposedSteps,
          }

          writer.write({
            type: 'tool-input-available',
            toolCallId: patchCallId,
            toolName: 'propose_plan_patches',
            input: patchPayload,
          })
          writer.write({
            type: 'tool-output-available',
            toolCallId: patchCallId,
            output: { ready: true, patchCount: proposedSteps.length },
          })

          prose = `I audited **${plan.name}** (currently **${report.score}%**, ${report.criticalCount} critical violation${report.criticalCount === 1 ? '' : 's'}) and assembled a **${proposedSteps.length}-step minimum-demolition remediation plan** above.\n\nClick **Apply All Fixes** to mutate the blueprint in one atomic undoable transaction (\`Cmd+Z\` to revert) and bring the plan to **100% compliance**.`
        } else {
          prose = `Current compliance score is **${report.score}%** with ${report.violations.length} active issue(s). Select any violation in the Violations tab or drag interior walls on the blueprint to adjust clearances live.`
        }
      }

      writer.write({ type: 'text-start', id: textId })
      // Stream prose in small natural chunks
      const words = prose.split(' ')
      for (let i = 0; i < words.length; i += 4) {
        const chunk =
          words.slice(i, i + 4).join(' ') + (i + 4 < words.length ? ' ' : '')
        writer.write({ type: 'text-delta', id: textId, delta: chunk })
        await new Promise(r => setTimeout(r, 18))
      }
      writer.write({ type: 'text-end', id: textId })
      writer.write({ type: 'finish-step' })
      writer.write({ type: 'finish' })
    },
  })

  return createUIMessageStreamResponse({
    stream,
    headers: { 'X-Datum-Demo-Mode': 'true' },
  })
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      messages: UIMessage[]
      plan: FloorPlan
      rules: CodeRule[]
    }

    const { messages, plan, rules } = body
    if (!plan || !rules) {
      return Response.json(
        { error: 'Missing plan or rules context.' },
        { status: 400 },
      )
    }

    const model = getModel()
    if (!model) {
      const prompt = extractLatestUserText(messages)
      return buildDemoCopilotResponse(prompt, plan, rules)
    }

    const report = runDeterministicAudit(plan, rules)
    const modelMessages = await convertToModelMessages(messages)

    const providerOptions = getMetaProviderOptions()
    const result = streamText({
      model,
      ...(providerOptions ? { providerOptions } : {}),
      stopWhen: stepCountIs(5),
      system: `You are Datum Architect Copilot, a licensed architectural code-compliance specialist embedded inside a deterministic 2D CAD workstation.
Always call \`get_audit_summary\` first if you need exact violation measurements.
When the user asks to fix issues or make the plan compliant, call \`propose_plan_patches\` with exact PlanPatch objects referencing ONLY valid wall/door/room IDs from the current floor plan.
When the user asks to test or add a custom municipal requirement (like "check against 42 inch hallway rule"), call \`compile_and_add_rule\`.
Keep responses crisp, technical, and grounded in exact inch dimensions and code citations.
Do NOT repeat the list of patches verbatim or tell the user to click/tap a button in your closing text; the interactive patch card above already displays every step and its apply state.

Current Floor Plan Topology:
- Plan: ${plan.name} (${plan.occupancy}, ${plan.widthInches}" x ${plan.heightInches}")
- Unlocked movable walls: ${JSON.stringify(
        plan.walls
          .filter(w => !w.isExterior && !w.locked)
          .map(w => ({ id: w.id, label: w.label, start: w.start, end: w.end })),
      )}
- Doors: ${JSON.stringify(
        plan.doors.map(d => ({
          id: d.id,
          label: d.label,
          wallId: d.wallId,
          width: d.width,
          type: d.type,
          swingSide: d.swingSide,
        })),
      )}
- Rooms: ${JSON.stringify(
        plan.rooms.map(r => ({
          id: r.id,
          name: r.name,
          type: r.type,
          hasEgressWindow: r.hasEgressWindow,
        })),
      )}`,
      messages: modelMessages,
      tools: {
        get_audit_summary: tool({
          description:
            'Returns the live deterministic compliance score, violation count, and exact measurements from the geometry engine.',
          inputSchema: z.object({}),
          execute: async () => ({
            planName: plan.name,
            occupancy: plan.occupancy,
            score: report.score,
            criticalCount: report.criticalCount,
            warningCount: report.warningCount,
            computeTimeMs: report.computeTimeMs,
            violations: report.violations.map(v => ({
              id: v.id,
              code: v.code,
              title: v.title,
              severity: v.severity,
              entityId: v.entityId,
              measuredValue: v.measuredValue,
              requiredValue: v.requiredValue,
              unit: v.unit,
              suggestedPatch: v.suggestedPatch,
            })),
          }),
        }),
        propose_plan_patches: tool({
          description:
            'Emits a structured multi-step remediation card in chat with an interactive Apply All Fixes button that mutates the CAD blueprint.',
          inputSchema: ProposePatchesToolInputSchema,
          execute: async args => ({
            ready: true,
            patchCount: args.patches.length,
          }),
        }),
        compile_and_add_rule: tool({
          description:
            'Compiles a natural-language municipal building code constraint into a typed CodeRule and surfaces a one-click card to add it to the active rule set.',
          inputSchema: CompiledRuleItemSchema,
          execute: async rule => ({
            added: true,
            rule: {
              ...rule,
              source: 'ai_compiled' as const,
              enabled: true,
            },
          }),
        }),
      },
    })

    return result.toUIMessageStreamResponse()
  } catch (error) {
    console.error('[copilot] error:', error)
    return Response.json({ error: 'Copilot request failed.' }, { status: 500 })
  }
}
