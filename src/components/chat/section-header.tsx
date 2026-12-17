import { cn } from '~/lib/utils'

export function SectionHeader({
  intro,
  label,
  icon,
  actionComp = null,
  description
}: {
  intro?: boolean
  label: string
  icon: React.ReactNode
  actionComp?: React.ReactNode
  description?: string
}) {
  return (
    <>
      <div className='flex w-full justify-between px-4 pb-1'>
        <div
          className={cn(
            'text-muted-foreground flex items-center justify-center gap-1 pt-2 pb-1',
            intro && 'floating:text-(--olive)'
          )}
        >
          {icon}
          <h2
            className={cn(
              'text-xs font-medium tracking-wide uppercase',
              intro
                ? 'floating:font-[ChatSerif,serif] floating:text-[2rem] floating:leading-[1.1] floating:font-semibold floating:tracking-[-0.035em] floating:normal-case floating:text-foreground floating:@min-[640px]:text-[2.5rem]'
                : 'floating:text-(--olive)'
            )}
          >
            {label}
          </h2>
        </div>
        {actionComp}
      </div>
      {description && (
        <div className='flex flex-col gap-4 px-4 pb-2'>
          <p className='text-muted-foreground text-sm'>{description}</p>
        </div>
      )}
    </>
  )
}
