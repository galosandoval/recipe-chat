import '@testing-library/jest-dom'
import { fireEvent, render, screen } from '@testing-library/react'
import { TooltipProvider } from '~/components/ui/tooltip'
import { Button } from './button'

it('shows the icon label on hover and preserves the click action', async () => {
  const onClick = jest.fn()
  render(<Button size='icon' aria-label='Search' onClick={onClick} />, {
    wrapper: TooltipProvider
  })
  const button = screen.getByRole('button', { name: 'Search' })
  expect(screen.queryByRole('tooltip')).toBeNull()
  fireEvent.pointerMove(button, { pointerType: 'mouse' })
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Search')
  fireEvent.click(button)
  expect(onClick).toHaveBeenCalledTimes(1)
  expect(screen.queryByRole('tooltip')).toBeNull()
})

it('shows the icon label on focus and dismisses it on Escape', async () => {
  render(<Button size='icon' aria-label='Back' />, { wrapper: TooltipProvider })
  const button = screen.getByRole('button', { name: 'Back' })
  fireEvent.focus(button)
  expect(await screen.findByRole('tooltip')).toHaveTextContent('Back')
  fireEvent.keyDown(button, { key: 'Escape' })
  expect(screen.queryByRole('tooltip')).toBeNull()
})

it('keeps labeled text buttons free of tooltips', () => {
  render(<Button aria-label='Save recipe'>Save</Button>, {
    wrapper: TooltipProvider
  })
  fireEvent.focus(screen.getByRole('button'))
  expect(screen.queryByRole('tooltip')).toBeNull()
})

it('keeps touch icon buttons labeled and clickable without a tooltip', () => {
  const media = window.matchMedia('')
  const matchMedia = jest.spyOn(window, 'matchMedia').mockReturnValue({
    ...media,
    matches: false
  })
  try {
    const onClick = jest.fn()
    render(<Button size='icon' aria-label='Edit' onClick={onClick} />, {
      wrapper: TooltipProvider
    })
    const button = screen.getByRole('button', { name: 'Edit' })
    fireEvent.focus(button)
    expect(screen.queryByRole('tooltip')).toBeNull()
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledTimes(1)
  } finally {
    matchMedia.mockRestore()
  }
})
