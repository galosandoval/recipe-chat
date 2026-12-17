import { labelInitialFilters } from './recipe-filters/label-initial-filters'
import { dailySuggestions } from './daily-suggestions'
import { Button as PromptButton } from '~/components/ui/button'
import { cn } from '~/lib/utils'
import {
  selectChatFilters,
  useFiltersByUserId
} from '~/hooks/use-filters-by-user-id'
import { useEffect, useState, type MouseEvent } from 'react'
import { useTranslations } from '~/hooks/use-translations'
import {
  LoginDrawerDialog,
  SignUpDrawerDialog
} from '~/components/auth/auth-drawer-dialogs'
import { useSession } from 'next-auth/react'
import { useChatStore } from './chat-store'
import { useChatSessionContext } from './use-chat-session'
import { Button } from '~/components/button'
import {
  ArrowUpRightIcon,
  ClockIcon,
  CompassIcon,
  SunriseIcon,
  SunIcon,
  SunsetIcon,
  SparklesIcon,
  UserPlusIcon,
  UtensilsIcon,
  PencilIcon,
  SettingsIcon
} from 'lucide-react'
import { useChatDrawerStore } from './chat-drawer-store'
import { useTasteProfileDrawerStore } from '~/components/taste-profile/taste-profile-drawer-store'
import { api } from '~/trpc/react'
import { Toggle } from '~/components/toggle'
import { FiltersByUser } from './recipe-filters/recipe-filters'
import { SectionHeader } from './section-header'
import { Badge } from '../badge'

function useContextWelcome() {
  const t = useTranslations()
  const context = useChatDrawerStore((s) => s.context)

  const page = context.page === 'recipe-detail' ? 'recipeDetail' : context.page
  const welcome = t.valueProps.welcome[page]

  const description =
    context.page === 'recipe-detail'
      ? t.valueProps.welcome.recipeDetail.replace(
          'description',
          context.recipe.name
        )
      : welcome.description

  return {
    title: welcome.title,
    description,
    firstButton: welcome.firstButton,
    secondButton: welcome.secondButton,
    thirdButton: welcome.thirdButton
  }
}

export function ChatWelcome({ dailyPick }: { dailyPick?: boolean }) {
  const messages = useChatStore((state) => state.messages)
  const reset = useChatStore((state) => state.reset)
  const { isStreaming, sendMessage } = useChatSessionContext()
  const session = useSession()
  const welcome = useContextWelcome()
  const page = useChatDrawerStore((s) => s.context.page)
  const isAuthenticated = session.status === 'authenticated'

  const handleFillMessage = (e: MouseEvent<HTMLButtonElement>) => {
    const messageContent = e.currentTarget.innerText

    if (isStreaming) return

    if (messages.length === 0) {
      reset()
    }

    sendMessage(messageContent)
  }

  const footer = (
    <>
      {isAuthenticated && <ChatOptions />}
      <FiltersByUser />
      {isAuthenticated && <TasteProfileSummary />}
    </>
  )

  if (isAuthenticated && dailyPick && page === 'recipes') {
    return (
      <div className='flex flex-col gap-5'>
        <DailyPick
          userId={session.data.user.id}
          firstName={session.data.user.name?.trim()}
        />
        {footer}
      </div>
    )
  }

  return (
    <div className='floating:max-w-none mx-auto flex w-full max-w-sm flex-col items-center justify-center gap-2 py-2'>
      <div className='flex w-full flex-1 flex-col items-center justify-center'>
        <SectionHeader
          intro
          icon={<SparklesIcon size={16} />}
          label={welcome.title}
          description={welcome.description}
        />

        <div className='flex flex-wrap justify-center gap-2 px-4'>
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='rounded-full'
            onClick={handleFillMessage}
            disabled={isStreaming}
          >
            {welcome.firstButton}
          </Button>
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='rounded-full'
            onClick={handleFillMessage}
            disabled={isStreaming}
          >
            {welcome.secondButton}
          </Button>
          <Button
            type='button'
            variant='outline'
            size='sm'
            className='rounded-full'
            onClick={handleFillMessage}
            disabled={isStreaming}
          >
            {welcome.thirdButton}
          </Button>
        </div>
      </div>

      {footer}

      <Auth />
    </div>
  )
}

function ChatOptions() {
  const t = useTranslations()
  const session = useSession()
  const isAuthenticated = session.status === 'authenticated'
  const userId = session.data?.user?.id ?? ''
  const usePantry = useChatStore((s) => s.usePantry)
  const setUsePantry = useChatStore((s) => s.setUsePantry)

  const { data: pantry, isLoading } = api.pantry.byUserId.useQuery(
    { userId },
    { enabled: isAuthenticated && !!userId }
  )

  if (!isAuthenticated || isLoading) return null
  if ((pantry?.ingredients.length ?? 0) === 0) return null

  return (
    <div className='flex w-full flex-col'>
      <SectionHeader
        icon={<SettingsIcon size={16} />}
        label={t.valueProps.chatOptions}
      />
      <div className='px-4'>
        <Toggle
          pressed={usePantry}
          onPressedChange={setUsePantry}
          label={t.valueProps.usePantry}
          id='usePantry'
        />
      </div>
    </div>
  )
}

const profileLabel = 'floating:whitespace-normal text-xs capitalize'

function TasteProfileSummary() {
  const t = useTranslations()
  const { data: profile, isLoading } = api.tasteProfile.get.useQuery()
  const openTasteProfile = useTasteProfileDrawerStore((s) => s.open)

  if (isLoading) return null

  if (!profile) {
    return (
      <div className='flex w-full flex-col pt-2'>
        <SectionHeader
          icon={<UtensilsIcon size={16} />}
          label={t.valueProps.tasteProfile}
        />
        <div className='flex flex-col items-center gap-2 px-4'>
          <p className='text-muted-foreground text-sm'>
            {t.valueProps.tasteProfileQuizPrompt}
          </p>
          <Button
            variant='outline'
            className='w-full'
            onClick={openTasteProfile}
          >
            {t.valueProps.takeQuiz}
          </Button>
        </div>
      </div>
    )
  }

  const editLink = (
    <Button
      variant='ghost'
      size='sm'
      className='text-muted-foreground'
      onClick={openTasteProfile}
    >
      <PencilIcon className='h-4 w-4' />
    </Button>
  )

  const activeDietary = profile.dietaryRestrictions.filter((r) => r !== 'none')

  return (
    <div className='flex w-full flex-col pt-2'>
      <SectionHeader
        icon={<UtensilsIcon size={16} />}
        label={t.valueProps.tasteProfile}
        actionComp={editLink}
      />
      <div className='flex flex-col gap-3 px-4'>
        <ProfileRow label={t.valueProps.skill}>
          <Badge
            variant='muted'
            labelClassName={profileLabel}
            label={profile.cookingSkill}
          />
        </ProfileRow>

        <ProfileRow label={t.valueProps.household}>
          <Badge
            variant='muted'
            labelClassName={profileLabel}
            label={profile.householdSize.toString()}
          />
        </ProfileRow>

        {profile.cuisinePreferences.length > 0 && (
          <ProfileRow label={t.valueProps.cuisines}>
            <div className='flex flex-wrap justify-end gap-1'>
              {profile.cuisinePreferences.map((c) => (
                <Badge
                  variant='muted'
                  labelClassName={profileLabel}
                  label={c}
                  key={c}
                />
              ))}
            </div>
          </ProfileRow>
        )}

        {activeDietary.length > 0 && (
          <ProfileRow label={t.valueProps.dietary}>
            <div className='flex flex-wrap justify-end gap-1'>
              {activeDietary.map((r) => (
                <Badge
                  variant='muted'
                  labelClassName={profileLabel}
                  label={r}
                  key={r}
                />
              ))}
            </div>
          </ProfileRow>
        )}

        {profile.healthGoals.length > 0 && (
          <ProfileRow label={t.valueProps.goals}>
            <div className='flex flex-wrap justify-end gap-1'>
              {profile.healthGoals.map((g) => (
                <Badge
                  variant='muted'
                  labelClassName={profileLabel}
                  label={g}
                  key={g}
                />
              ))}
            </div>
          </ProfileRow>
        )}
      </div>
    </div>
  )
}

function ProfileRow({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className='flex items-start justify-between gap-2 text-sm'>
      <span className='text-muted-foreground shrink-0'>{label}</span>
      <div className='flex flex-wrap justify-end gap-1'>{children}</div>
    </div>
  )
}

function Auth() {
  const session = useSession()
  const isAuthenticated = session.status === 'authenticated'
  const t = useTranslations()

  if (isAuthenticated) return null

  return (
    <div className='flex w-full flex-col items-center justify-center'>
      <SectionHeader
        description={t.valueProps.createAccountDescription}
        icon={<UserPlusIcon size={16} />}
        label={t.valueProps.createAccount}
      />
      <div className='flex w-full flex-col px-4'>
        <SignUpDrawerDialog
          trigger={<Button icon={<UserPlusIcon />}>{t.nav.menu.signUp}</Button>}
        />
        <LoginDrawerDialog
          trigger={
            <Button variant='link' className='text-foreground text-xs'>
              {t.nav.menu.login}
            </Button>
          }
        />
      </div>
    </div>
  )
}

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
  const active = selectChatFilters(filters ?? [], ids)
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
      profile,
      filters: labelInitialFilters(active, t).map((filter) => filter.name),
      ingredients: pantryEnabled
        ? (pantry?.ingredients.map((i) => i.itemName) ?? [])
        : []
    })
  }
}

function DailyPick({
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
          ? 'text-background bg-(--olive) p-[22px] hover:bg-(--olive)/95'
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
