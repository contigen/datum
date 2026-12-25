import type { Metadata } from 'next'
import { Host_Grotesk, Geist_Mono } from 'next/font/google'
import './globals.css'

const hostGrotesk = Host_Grotesk({
  subsets: ['latin'],
  variable: '--font-host-grotesk',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  weight: ['400', '500', '600', '700'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: 'DATUM — Spatial Building-Code & ADA Compliance Workstation',
  description:
    'Browser-native dark-mode CAD compliance workstation combining deterministic 2D computational geometry with an agentic architectural compliance engine.',
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang='en'
      className={`dark ${hostGrotesk.variable} ${geistMono.variable}`}
      suppressHydrationWarning
    >
      <body
        className='min-h-screen bg-[#0A0B0E] text-[#F2F4F8] font-sans antialiased selection:bg-white/15 selection:text-white'
        suppressHydrationWarning
      >
        {children}
      </body>
    </html>
  )
}
