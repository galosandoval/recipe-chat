'use client'

import { type ReactNode } from 'react'
import { TRPCReactProvider } from '~/trpc/react'
import { SessionProvider } from 'next-auth/react'
import type { Session } from 'next-auth'
import { Analytics } from '@vercel/analytics/react'
import {
  TranslationsContext,
  type AwaitedTranslations,
  type Translations
} from '~/hooks/use-translations'
import type { Locale } from '~/i18n-config'
import { TooltipProvider } from './ui/tooltip'
import { ThemeProvider } from './theme-provider'
import { Toaster } from 'sonner'
import { NavigationHandler } from './navigation-handler'
import { MotionConfig } from 'motion/react'
import { systemTheme } from '~/constants/theme'
import { ReactQueryDevtools } from '@tanstack/react-query-devtools'

export const Providers = ({
  children,
  session,
  translations,
  locale
}: {
  children: ReactNode
  session: Session | null
  translations: AwaitedTranslations
  locale: Locale
}) => {
  return (
    <TRPCReactProvider>
      <TranslationsContext.Provider
        value={{ translations: translations as Translations, locale }}
      >
        <SessionProvider session={session}>
          <ThemeProvider
            attribute='class'
            defaultTheme={systemTheme}
            enableSystem
            disableTransitionOnChange
          >
            {/* `reducedMotion="user"` honors the OS setting app-wide, so every
                Motion animation degrades to opacity-only/instant when requested. */}
            <MotionConfig reducedMotion='user'>
              <NavigationHandler />
              <TooltipProvider delayDuration={0}>{children}</TooltipProvider>
              <Toaster
                position='top-right'
                offset={12}
                mobileOffset={12}
                toastOptions={{
                  unstyled: true,
                  classNames: { toast: 'w-full' }
                }}
              />
              <Analytics />
            </MotionConfig>
          </ThemeProvider>
          <ReactQueryDevtools initialIsOpen={false} />
        </SessionProvider>
      </TranslationsContext.Provider>
    </TRPCReactProvider>
  )
}
