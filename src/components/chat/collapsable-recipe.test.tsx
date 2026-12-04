import '@testing-library/jest-dom'
import { act, render, screen, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { getMutationKey } from '@trpc/react-query'
import { api } from '~/trpc/react'
import { CollapsableRecipe } from './collapsable-recipe'
import { toRecipeDTOs } from './recipe-dto'

jest.mock('next-auth/react', () => ({
  useSession: () => ({ status: 'authenticated' })
}))

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: jest.fn() })
}))

jest.mock('~/hooks/use-translations', () => ({
  useTranslations: () => ({
    chat: { collapse: 'Collapse' },
    common: { save: 'Save' }
  })
}))

it.each(['upsert', 'generated'] as const)(
  're-enables Save when the chat %s mutation settles',
  async (procedure) => {
    const queryClient = new QueryClient()
    const client = api.createClient({ links: [] })
    const [recipe] = toRecipeDTOs([{ name: 'Quesadillas' }])
    const { promise, resolve } = Promise.withResolvers<void>()
    const mutation = queryClient.getMutationCache().build(queryClient, {
      mutationKey: getMutationKey(api.chats[procedure]),
      mutationFn: () => promise
    })
    const submission = mutation.execute(undefined)

    render(
      <QueryClientProvider client={queryClient}>
        <api.Provider client={client} queryClient={queryClient}>
          <CollapsableRecipe recipe={recipe} />
        </api.Provider>
      </QueryClientProvider>
    )

    const save = screen.getByRole('button', { name: 'Save' })
    expect(save).toBeDisabled()

    await act(async () => {
      resolve()
      await submission
    })

    await waitFor(() => expect(save).toBeEnabled())
  }
)
