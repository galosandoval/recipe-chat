import '@testing-library/jest-dom'
import { render, screen } from '@testing-library/react'
import { TooltipProvider } from '~/components/ui/tooltip'

const mockUsePathname = jest.fn(() => '/recipes/pasta')
jest.mock('next/navigation', () => ({
  usePathname: () => mockUsePathname()
}))

import { FabStack } from './fab-stack'
import { useFabStackStore } from './fab-stack-store'

function renderStack() {
  return render(<FabStack />, { wrapper: TooltipProvider })
}

beforeEach(() => {
  useFabStackStore.setState({ fabs: [] })
  mockUsePathname.mockReturnValue('/recipes/pasta')
})

describe('FabStack', () => {
  it('renders nothing when no FAB is registered', () => {
    const { container } = renderStack()
    expect(container.querySelectorAll('button')).toHaveLength(0)
  })

  it('renders each registered FAB with its aria-label and click handler', () => {
    const onClick = jest.fn()
    useFabStackStore.getState().register({
      id: 'edit',
      priority: 1,
      ariaLabel: 'Edit recipe',
      icon: <span>icon</span>,
      onClick
    })
    renderStack()

    const button = screen.getByRole('button', { name: 'Edit recipe' })
    button.click()
    expect(onClick).toHaveBeenCalledTimes(1)
  })

  it('renders FABs in priority order (lowest priority first in the DOM)', () => {
    const { register } = useFabStackStore.getState()
    register({
      id: 'edit',
      priority: 2,
      ariaLabel: 'Edit',
      icon: null,
      onClick: () => {}
    })
    register({
      id: 'chat',
      priority: 1,
      ariaLabel: 'Chat',
      icon: null,
      onClick: () => {}
    })
    renderStack()

    const labels = screen
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label'))
    expect(labels).toEqual(['Chat', 'Edit'])
  })

  it('renders without a router context, where the pathname is null', () => {
    // Every jsdom render is one: nothing puts an App Router above the tree, so
    // `usePathname` answers null and an unguarded read throws for any suite
    // that mounts a FAB rather than for this component's own tests.
    mockUsePathname.mockReturnValue(null as unknown as string)
    useFabStackStore.getState().register({
      id: 'chat',
      priority: 0,
      ariaLabel: 'Open chat',
      icon: null,
      onClick: () => {}
    })

    expect(() => renderStack()).not.toThrow()
    expect(screen.getByRole('button', { name: 'Open chat' })).toBeVisible()
  })

  it('sits at the resting offset on routes without a bottom input footer', () => {
    mockUsePathname.mockReturnValue('/recipes/pasta')
    useFabStackStore.getState().register({
      id: 'chat',
      priority: 0,
      ariaLabel: 'Open chat',
      icon: null,
      onClick: () => {}
    })
    const { container } = renderStack()

    const column = container.firstElementChild
    expect(column).toHaveClass('bottom-3')
    expect(column).not.toHaveClass('bottom-28')
  })

  it('lifts the FAB column above the sticky lists footer input on mobile', () => {
    mockUsePathname.mockReturnValue('/lists')
    useFabStackStore.getState().register({
      id: 'chat',
      priority: 0,
      ariaLabel: 'Open chat',
      icon: null,
      onClick: () => {}
    })
    const { container } = renderStack()

    const column = container.firstElementChild
    expect(column).toHaveClass('bottom-28')
    expect(column).not.toHaveClass('bottom-3')
    // The composer is present on desktop too, so nothing may reset the offset
    // back down at the `sm` breakpoint.
    expect(column).not.toHaveClass('sm:bottom-6')
  })

  it('renders a custom `render` FAB instead of the default button', () => {
    useFabStackStore.getState().register({
      id: 'add',
      priority: 1,
      render: () => (
        <button type='button' aria-label='Add recipe'>
          add
        </button>
      )
    })
    renderStack()
    expect(
      screen.getByRole('button', { name: 'Add recipe' })
    ).toBeInTheDocument()
  })
})
