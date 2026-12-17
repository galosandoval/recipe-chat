import type { Filter } from '~/generated/prisma/client'
import type { Translations } from '~/hooks/use-translations'

/**
 * Replaces a stock filter's slug name (e.g. `under-30-minutes`) with its
 * localized label, leaving user-created filter names untouched.
 */
export function labelInitialFilters(filters: Filter[], t: Translations) {
  return filters.map((f) => {
    let label = f.name
    if (Object.hasOwn(t.filters.initial, f.name)) {
      label = t.filters.initial[
        f.name as keyof typeof t.filters.initial
      ] as string
    }
    return { ...f, name: label }
  })
}
