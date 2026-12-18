import { migrateRecipeOptions } from '~/server/api/migrations/historical-recipe-options'
import { createPrismaClient } from '~/server/prisma-client'

const db = createPrismaClient()

migrateRecipeOptions(db)
  .then((count) =>
    console.log(`Converted Recipe Options in ${count} Messages.`)
  )
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => db.$disconnect())
