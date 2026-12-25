import type { Metadata } from 'next'
import { WorkstationClient } from '@/components/WorkstationClient'

export const metadata: Metadata = {
  title: 'Studio — DATUM Spatial Code Workstation',
  description:
    'Interactive browser-native CAD floor-plan compliance workstation with deterministic geometry checks and Meta Muse AI remediation.',
}

interface StudioPageProps {
  searchParams: Promise<{ preset?: string }>
}

export default async function StudioPage({ searchParams }: StudioPageProps) {
  const params = await searchParams
  return <WorkstationClient initialPreset={params.preset} />
}
