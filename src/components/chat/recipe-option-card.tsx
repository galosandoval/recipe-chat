import { Card } from '~/components/card'

/**
 * Show a Recipe Option's name, description, main ingredients, and action.
 *
 * Purely presentational and free of chat context, so the marketing landing can
 * render the same card the chat does and stay visually in sync with it.
 */
export function RecipeOptionCard({
  name,
  description,
  mainIngredients,
  action
}: {
  name: string
  description?: string | null
  mainIngredients?: string
  action?: React.ReactNode
}) {
  return (
    <Card className='bg-card' contentClassName='flex flex-col h-full'>
      <h3 className='text-secondary-foreground font-semibold'>{name}</h3>
      {description && <p className='text-xs'>{description}</p>}
      {mainIngredients && <p className='mt-1 text-xs'>{mainIngredients}</p>}
      {action && (
        <div className='mt-auto flex justify-end self-end pt-2'>{action}</div>
      )}
    </Card>
  )
}
