import React from "react"
import type { Metadata } from "next"
import { Inter } from "next/font/google"
import "./globals.css"
import { ThemeProvider } from "@/components/theme-provider"
import { AuthGuard } from "@/components/auth-guard"
import { LanguageProvider } from "@/contexts/language-context"
import { DynamicLayout } from "@/components/dynamic-layout"
import { TotpPromptHost } from "@/components/totp-prompt-host"

const inter = Inter({ subsets: ["latin"] })

export const metadata: Metadata = {
  title: "DGS Admin Dashboard",
  description: "Admin dashboard for management of the DGS platform",
   
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {

  return (
    <html suppressHydrationWarning>
      <body className={inter.className}>
        <div className="min-h-screen flex flex-col">
          <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
            <LanguageProvider>
              <DynamicLayout>
                <AuthGuard>
                  {children}
                </AuthGuard>
                <TotpPromptHost />
              </DynamicLayout>
            </LanguageProvider>
          </ThemeProvider>
        </div>
      </body>
    </html>
  )
}
