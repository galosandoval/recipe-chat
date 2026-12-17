import { useEffect, useState } from 'react'
import {
  ArrowUpRightIcon,
  ClockIcon,
  CompassIcon,
  SunriseIcon,
  SunIcon,
  SunsetIcon
} from 'lucide-react'
import { api } from '~/trpc/react'
import { Button } from '~/components/button'
import { useChatStore } from './chat-store'
import { useChatSessionContext } from './use-chat-session'
import { labelInitialFilters } from './recipe-filters/label-initial-filters'
import { cuisineOptions } from '~/schemas/taste-profile-schema'
import {
  useTranslations,
  type AwaitedTranslations
} from '~/hooks/use-translations'
import { Button as PromptButton } from '~/components/ui/button'
import { cn } from '~/lib/utils'
import {
  selectChatFilters,
  useFiltersByUserId
} from '~/hooks/use-filters-by-user-id'

function mealPeriod(): 'morning' | 'afternoon' | 'evening' {
  const hour = new Date().getHours()
  if (hour < 11) return 'morning'
  if (hour < 17) return 'afternoon'
  return 'evening'
}

function useMealPeriod() {
  const [period, setPeriod] = useState(mealPeriod)
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>
    function refresh() {
      clearTimeout(timer)
      const current = mealPeriod()
      setPeriod(current)
      const next = new Date()
      next.setHours(
        { morning: 11, afternoon: 17, evening: 24 }[current],
        0,
        0,
        0
      )
      timer = setTimeout(refresh, Math.max(1, next.getTime() - Date.now()))
    }
    refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  return period
}

function dailySuggestions({
  copy,
  ready,
  period,
  rotation,
  ingredients,
  filters,
  profile
}: {
  ready: boolean
  copy: AwaitedTranslations['chat']['dailyPick']
  period: 'morning' | 'afternoon' | 'evening'
  rotation: number
  ingredients: (string | null | undefined)[]
  filters: string[]
  profile?: {
    dietaryRestrictions: string[]
    cuisinePreferences: string[]
    householdSize: number
  } | null
}) {
  const meal = copy[period]
  const restricted = profile?.dietaryRestrictions.some(
    (value) => value !== 'none'
  )
  const constrained = !ready || restricted || filters.length > 0
  const sets = [
    {
      pick: constrained ? meal.flexible : meal.prompt,
      practical: meal.quick,
      discover: meal.discover
    },
    { pick: meal.comfort, practical: meal.ahead, discover: meal.texture },
    { pick: meal.seasonal, practical: meal.simple, discover: meal.spices }
  ]
  const { pick, practical, discover } = sets[rotation % sets.length]
  const available = [
    ...new Set(
      ingredients
        .map((name) => name?.trim())
        .filter((name): name is string => !!name)
    )
  ]
  function rotatingChoice(values: string[]) {
    return values.length ? values[rotation % values.length] : undefined
  }
  const ingredient = rotatingChoice(available)
  const cuisines =
    profile?.cuisinePreferences.filter((name) =>
      constrained
        ? cuisineOptions.some((option) => option === name)
        : name.trim()
    ) ?? []
  const cuisine = rotatingChoice(cuisines)
  const servings = profile
    ? copy.servings.replace('{count}', String(profile.householdSize))
    : ''
  const constraints = [
    restricted && copy.dietary,
    ...(filters.length > 1 || (restricted && filters.length)
      ? [copy.filters]
      : filters)
  ]

  const customize = (title: string, ...details: (string | undefined)[]) =>
    [title + servings, ...details, ...constraints].filter(Boolean).join(' · ')

  let personal = pick
  let pantry
  if (ingredient && constrained) pantry = copy.usePantry
  else if (ingredient) {
    const template =
      rotation % sets.length === 0 ? meal.pantry : pick + copy.withIngredient
    personal = template.replace('{ingredient}', () => ingredient)
  }
  return {
    pick: customize(personal, cuisine, pantry),
    practical: customize(practical),
    discover: customize(discover)
  }
}

function useDailySuggestions(userId: string) {
  const t = useTranslations()
  const copy = t.chat.dailyPick
  const period = useMealPeriod()
  const meal = copy[period]
  const { data: profile } = api.tasteProfile.get.useQuery()
  const { data: pantry } = api.pantry.byUserId.useQuery({ userId })
  const { data: filters } = useFiltersByUserId()
  const ids = useChatStore((s) => s.chatFilterIds)
  const pantryEnabled = useChatStore((s) => s.usePantry)
  const ready = profile !== undefined && filters !== undefined
  const active = ready ? selectChatFilters(filters, ids) : []
  const [rotation, setRotation] = useState(0)
  return {
    period,
    meal,
    copy,
    rotate: () => setRotation((value) => value + 1),
    ...dailySuggestions({
      copy,
      period,
      rotation,
      ready,
      profile: ready ? profile : null,
      filters: labelInitialFilters(active, t).map((filter) => filter.name),
      ingredients:
        ready && pantryEnabled
          ? (pantry?.ingredients.map((i) => i.itemName) ?? [])
          : []
    })
  }
}

export function DailyPick({
  firstName,
  userId
}: {
  firstName?: string
  userId: string
}) {
  const { period, meal, copy, pick, practical, discover, rotate } =
    useDailySuggestions(userId)
  const MealIcon = {
    morning: SunriseIcon,
    afternoon: SunIcon,
    evening: SunsetIcon
  }[period]
  return (
    <div className='@container flex flex-col gap-3'>
      <div className='mb-2'>
        <p className='text-muted-foreground flex items-center gap-2 text-sm font-semibold'>
          <MealIcon className='text-primary size-5' aria-hidden='true' />
          {meal.greeting}
          {firstName && `, ${firstName}`}
        </p>
        <h1 className='mt-1 font-[family-name:ChatSerif] text-[2rem] leading-tight font-bold @lg:text-[2.5rem]'>
          {meal.question}
        </h1>
      </div>
      <div aria-live='polite' className='flex flex-col gap-3'>
        <Suggestion label={copy.label} title={pick} hint={copy.hint} featured />
        <div className='grid gap-3 @min-[20rem]:grid-cols-2'>
          <Suggestion
            icon={<ClockIcon aria-hidden='true' />}
            title={practical}
          />
          <Suggestion
            icon={<CompassIcon aria-hidden='true' />}
            title={discover}
          />
        </div>
      </div>
      <Button
        type='button'
        size='sm'
        variant='outline'
        className='self-center focus-visible:ring-2 focus-visible:ring-offset-2 motion-reduce:transition-none'
        onMouseDown={(event) => event.preventDefault()}
        onClick={rotate}
      >
        {copy.more}
      </Button>
    </div>
  )
}

function Suggestion({
  label,
  title,
  hint,
  featured,
  icon
}: {
  icon?: React.ReactNode
  label?: string
  title: string
  hint?: string
  featured?: boolean
}) {
  const { sendMessage, isStreaming } = useChatSessionContext()
  return (
    <PromptButton
      type='button'
      disabled={isStreaming}
      onClick={() => sendMessage(title, { preserveDraft: true })}
      className={cn(
        'group h-auto w-full min-w-0 justify-between gap-3 rounded-[18px] text-left whitespace-normal focus-visible:ring-2 focus-visible:ring-offset-2 motion-reduce:transition-none',
        featured
          ? 'text-accent-foreground bg-accent hover:bg-accent/95 p-[22px]'
          : 'bg-card text-foreground border-foreground/15 hover:bg-bubble items-start border p-3.5'
      )}
    >
      <span className='flex min-w-0 flex-col gap-2'>
        {icon && <span className='text-primary mb-1'>{icon}</span>}
        {label && <span className='text-sm font-semibold'>{label}</span>}
        <strong
          className={cn(
            'leading-snug font-semibold wrap-anywhere underline-offset-4 group-hover:underline group-focus-visible:underline',
            featured
              ? 'font-[family-name:ChatSerif] text-2xl leading-tight'
              : 'text-base'
          )}
        >
          {title}
        </strong>
        {hint && <span className='text-sm font-normal'>{hint}</span>}
      </span>
      {featured && <ArrowUpRightIcon aria-hidden='true' />}
    </PromptButton>
  )
}
