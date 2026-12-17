'use client'

import {
  createContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode
} from 'react'

export const DesktopNavigationContext = createContext(false)

export function NavigationFrame({ children }: { children: ReactNode }) {
  const measure = useRef<HTMLDivElement>(null)
  const [desktop, setDesktop] = useState(false)

  useLayoutEffect(() => {
    const element = measure.current
    if (!element) return

    // A rem-based container query follows text zoom as well as viewport changes.
    const update = () => setDesktop(element.offsetWidth > 0)
    const observer = new ResizeObserver(update)
    observer.observe(element)
    update()
    return () => observer.disconnect()
  }, [])

  return (
    <DesktopNavigationContext.Provider value={desktop}>
      <div className='flex h-full w-full flex-col'>
        <div aria-hidden className='@container mx-auto w-full max-w-[1100px]'>
          <div ref={measure} className='w-0 @min-[64rem]:w-px' />
        </div>
        {children}
      </div>
    </DesktopNavigationContext.Provider>
  )
}
