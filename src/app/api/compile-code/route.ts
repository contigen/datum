import { generateText, Output } from 'ai'
import { getMetaProviderOptions, getModel } from '@/lib/ai/model'
import { CompiledRulesSchema } from '@/lib/ai/schemas'
import type { CodeRule } from '@/lib/types'

function parseOrdinanceDemoFallback(rawText: string): {
  summary: string
  rules: CodeRule[]
} {
  const text = rawText.trim()
  const rules: CodeRule[] = []

  // Extract section citation if present
  const citeMatch = text.match(
    /((?:SFBC|LADBS|NYC|IBC|IRC|ADA|CBC|Ordinance|Ord\.|Sec\.|Section|§)\s*[A-Z0-9.\-§]+)/i,
  )
  const baseCitation = citeMatch
    ? citeMatch[1].replace(/\s+/g, ' ')
    : 'MUNI §402.1'

  // Strip citation codes when scanning for numeric dimensions so §1020.2.1 isn't misread as inches
  const dimText = text.replace(
    /(?:SFBC|LADBS|NYC|IBC|IRC|ADA|CBC|Ordinance|Ord\.|Sec\.|Section)\s*[A-Z0-9.\-§]+|§\s*[A-Z0-9.\-]+/gi,
    ' ',
  )
  const lower = dimText.toLowerCase()

  // Detect corridor / hallway width rules
  const corridorMatch =
    dimText.match(
      /(?:corridor|hallway|passage|aisle)[^.\n]{0,180}?\b(\d{2,3})\s*(?:"|in\b|inch|inches|-inch)/i,
    ) ??
    dimText.match(
      /\b(\d{2,3})\s*(?:"|in\b|inch|inches|-inch)[^.\n]{0,100}?(?:corridor|hallway|passage)/i,
    )
  if (corridorMatch) {
    const val = Number(corridorMatch[1])
    rules.push({
      id: `ai-corridor-${val}`,
      code: baseCitation,
      title: `${val}" Min Hallway / Corridor Width`,
      category: 'corridor',
      thresholdInches: val,
      appliesTo: ['corridor'],
      severity: 'critical',
      description: `Compiled municipal corridor clearance requirement: minimum ${val}" unobstructed width.`,
      source: 'ai_compiled',
      enabled: true,
    })
  }

  // Detect ADA turning circle rules
  const circleMatch =
    dimText.match(
      /(?:turning|wheelchair|circle|diameter|restroom|bathroom)[^.\n]{0,180}?\b(\d{2,3})\s*(?:"|in\b|inch|inches|-inch)/i,
    ) ??
    dimText.match(
      /\b(\d{2,3})\s*(?:"|in\b|inch|inches|-inch)[^.\n]{0,100}?(?:turning|diameter|circle)/i,
    )
  if (circleMatch) {
    const val = Number(circleMatch[1])
    rules.push({
      id: `ai-ada-circle-${val}`,
      code: baseCitation,
      title: `${val}" Wheelchair Turning Circle`,
      category: 'ada',
      thresholdInches: val,
      appliesTo: ['bathroom'],
      severity: 'critical',
      description: `Compiled accessibility requirement: minimum ${val}" diameter turning circle inside restrooms/bathrooms.`,
      source: 'ai_compiled',
      enabled: true,
    })
  }

  // Detect door clear width rules
  const doorMatch =
    dimText.match(
      /(?:door|doorway|opening)[^.\n]{0,180}?\b(\d{2,3})\s*(?:"|in\b|inch|inches|-inch)/i,
    ) ??
    dimText.match(
      /\b(\d{2,3})\s*(?:"|in\b|inch|inches|-inch)[^.\n]{0,100}?(?:door|doorway|clear\s*opening)/i,
    )
  if (doorMatch) {
    const val = Number(doorMatch[1])
    rules.push({
      id: `ai-door-width-${val}`,
      code: baseCitation,
      title: `${val}" Min Door Clear Opening`,
      category: 'door',
      thresholdInches: val,
      appliesTo: ['all_doors'],
      severity: 'critical',
      description: `Compiled municipal door clearance standard: at least ${val}" clear opening width.`,
      source: 'ai_compiled',
      enabled: true,
    })
  }

  // Detect habitable room area rules
  const areaMatch = dimText.match(
    /\b(\d{2,4})\s*(?:sq\.?\s*ft|sf|square\s*feet)/i,
  )
  if (areaMatch) {
    const val = Number(areaMatch[1])
    const applies = lower.includes('bedroom')
      ? ['bedroom']
      : lower.includes('living')
        ? ['living']
        : ['bedroom', 'living', 'office']
    rules.push({
      id: `ai-room-area-${val}`,
      code: baseCitation,
      title: `${val} sq ft Min Room Area`,
      category: 'room_area',
      thresholdInches: val,
      appliesTo: applies,
      severity: 'warning',
      description: `Compiled municipal minimum net floor area of ${val} sq ft for ${applies.join(', ')} spaces.`,
      source: 'ai_compiled',
      enabled: true,
    })
  }

  // Detect egress travel distance in feet
  const egressMatch = dimText.match(
    /(?:egress|travel\s*distance|exit)[^.\n]{0,120}?\b(\d{2,3})\s*(?:ft|feet|')/i,
  )
  if (egressMatch) {
    const feet = Number(egressMatch[1])
    rules.push({
      id: `ai-egress-travel-${feet}`,
      code: baseCitation,
      title: `${feet} ft Max Egress Travel Distance`,
      category: 'egress',
      thresholdInches: feet * 12,
      appliesTo: ['habitable'],
      severity: 'critical',
      description: `Compiled maximum exit access travel distance of ${feet} feet (${feet * 12} inches).`,
      source: 'ai_compiled',
      enabled: true,
    })
  }

  // Default fallback if text had a dimension without explicit category keyword
  if (rules.length === 0) {
    const unitNum = dimText.match(/\b(\d{2,3})\s*(?:"|in\b|inch|inches|-inch)/i)
    const val = unitNum ? Number(unitNum[1]) : 42
    rules.push({
      id: `ai-muni-corridor-${val}`,
      code: baseCitation,
      title: `${val}" Municipal Corridor Clearance`,
      category: 'corridor',
      thresholdInches: val,
      appliesTo: ['corridor'],
      severity: 'critical',
      description: `Compiled from pasted ordinance text: enforces ${val}" minimum corridor clearance.`,
      source: 'ai_compiled',
      enabled: true,
    })
  }

  return {
    summary: `Compiled ${rules.length} executable geometric rule${rules.length === 1 ? '' : 's'} from municipal ordinance text.`,
    rules,
  }
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { rawText?: string }
    const rawText = body.rawText?.trim() ?? ''
    if (!rawText) {
      return Response.json(
        { error: 'Please provide municipal ordinance or building code text.' },
        { status: 400 },
      )
    }

    const model = getModel()
    if (!model) {
      const fallback = parseOrdinanceDemoFallback(rawText)
      return Response.json({
        ...fallback,
        demoMode: true,
      })
    }

    const providerOptions = getMetaProviderOptions()
    const { output } = await generateText({
      model,
      output: Output.object({ schema: CompiledRulesSchema }),
      ...(providerOptions ? { providerOptions } : {}),
      abortSignal: AbortSignal.timeout(28000),
      system: `You are a precision building code compiler for a deterministic 2D CAD engine.
Convert municipal zoning, fire, ADA, IBC, or IRC ordinance text into strict geometric CodeRule objects.
- Always express linear dimensions (corridor width, door width, ADA turning circle diameter, egress travel distance) in INCHES (multiply feet by 12).
- For category "room_area", put the minimum square footage in thresholdInches.
- For category "corridor", set appliesTo to ["corridor"] (and optionally "residential" or "commercial" if restricted).
- For category "ada", set appliesTo to ["bathroom"] or specified room types.
- For category "door", set appliesTo to ["all_doors"] or ["exit_doors"].
- Include exact section citations from the text.`,
      prompt: rawText,
    })

    const rules: CodeRule[] = output.rules.map(r => ({
      ...r,
      source: 'ai_compiled' as const,
      enabled: true,
    }))

    return Response.json({
      summary: output.summary,
      rules,
      demoMode: false,
    })
  } catch (error) {
    console.error('[compile-code] error:', error)
    return Response.json(
      { error: 'Failed to compile ordinance text.' },
      { status: 500 },
    )
  }
}
