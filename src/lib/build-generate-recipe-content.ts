export function buildGenerateRecipeContent(
  prefix: string,
  name: string,
  description: string
) {
  return `${prefix} ${name}: ${description}`
}

type Prompt = {
  role: string
  content: string
  generatedPrompt?: boolean | null
}

export function generatedRecipeName(
  message: Prompt,
  recipeNames: string[] = []
) {
  if (message.role !== 'user' || message.generatedPrompt === false) return
  const match =
    /^(?:Generate a recipe for|Generar una receta para) +([\s\S]+: [\s\S]*)$/.exec(
      message.content
    )
  if (!match) return
  const recipePrompt = match[1]
  return (
    recipeNames.find((name) => recipePrompt.startsWith(name + ': ')) ??
    recipePrompt.slice(0, recipePrompt.indexOf(': '))
  )
}

export function isEditableMessage(message: Prompt) {
  return (
    message.role === 'user' &&
    message.generatedPrompt !== true &&
    !generatedRecipeName(message)
  )
}
