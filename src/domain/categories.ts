import type { InterfaceLanguage } from './preferences'
import builtinCategories from '../default-vocabulary-set/categories.json'

declare const categoryIdBrand: unique symbol
export type CategoryId = number & { readonly [categoryIdBrand]: 'CategoryId' }
export type CategoryNames = { de: string; en?: string; ru?: string }
export interface CategoryData { id: CategoryId; names: CategoryNames }
export interface CategoryCatalogData {
  userCategories: CategoryData[]
  builtinNameOverrides: Array<{ id: CategoryId; names: Partial<CategoryNames> }>
  deletedCategoryIds: CategoryId[]
  nextUserCategoryId: number
}
export interface CategoryFilter { categoryIds?: CategoryId[]; uncategorized?: boolean }
export type CategoryNameErrors = Partial<Record<InterfaceLanguage, 'required' | 'duplicate'>>

export const defaultCategories: readonly CategoryData[] = builtinCategories.map((item) => ({ ...item, id: categoryId(item.id) }))

export function categoryId(value: number): CategoryId {
  if (!Number.isSafeInteger(value) || value === 0) throw new Error('A Category ID must be a nonzero safe integer.')
  return value as CategoryId
}

export function normalizeCategoryIds(values: readonly number[] | undefined): CategoryId[] {
  return [...new Set((values ?? []).filter((value) => Number.isSafeInteger(value) && value !== 0))] as CategoryId[]
}

export function normalizeCategoryCatalog(data?: CategoryCatalogData): CategoryCatalogData {
  const userCategories = (data?.userCategories ?? []).filter((item) => Number.isSafeInteger(item.id) && item.id < 0 && typeof item.names?.de === 'string' && item.names.de.trim() !== '')
    .map((item) => ({ id: item.id, names: cleanCategoryNames(item.names) }))
  const deletedCategoryIds = normalizeCategoryIds(data?.deletedCategoryIds)
  const builtinNameOverrides = (data?.builtinNameOverrides ?? []).filter((item) => Number.isSafeInteger(item.id) && item.id > 0)
    .map((item) => ({ id: item.id, names: Object.fromEntries(Object.entries(item.names ?? {}).filter(([language, value]) => ['de', 'en', 'ru'].includes(language) && typeof value === 'string').map(([language, value]) => [language, value.trim()])) }))
  const lowestId = [...userCategories.map((item) => item.id), ...deletedCategoryIds].reduce((lowest, id) => Math.min(lowest, id), 0)
  return {
    userCategories, deletedCategoryIds, builtinNameOverrides,
    nextUserCategoryId: Number.isSafeInteger(data?.nextUserCategoryId) && data!.nextUserCategoryId < lowestId ? data!.nextUserCategoryId : lowestId - 1,
  }
}

export function resolveCategories(data?: CategoryCatalogData, defaults = defaultCategories): CategoryData[] {
  const catalog = normalizeCategoryCatalog(data)
  const overrides = new Map(catalog.builtinNameOverrides.map((item) => [item.id, item.names]))
  return [...defaults.filter((item) => item.id > 0).map((item) => ({ id: item.id, names: { ...item.names, ...overrides.get(item.id) } })), ...catalog.userCategories]
    .filter((item) => !catalog.deletedCategoryIds.includes(item.id))
}

export function categoryLabel(category: CategoryData, language: InterfaceLanguage): string {
  return category.names[language]?.trim() || category.names.de
}

function normalizedLabel(value: string): string {
  return value.trim().replace(/\s+/gu, ' ').normalize('NFC').toLocaleLowerCase('de')
}

export function categoryNameConflicts(categories: readonly CategoryData[], id: CategoryId): InterfaceLanguage[] {
  const category = categories.find((item) => item.id === id)
  return category === undefined ? [] : (['de', 'en', 'ru'] as const).filter((language) => categories.some((other) => other.id !== id && normalizedLabel(categoryLabel(other, language)) === normalizedLabel(categoryLabel(category, language))))
}

export function validateCategoryNames(names: CategoryNames, categories: readonly CategoryData[], id?: CategoryId): CategoryNameErrors {
  const errors: CategoryNameErrors = {}
  if (names.de.trim() === '') errors.de = 'required'
  const previous = categories.find((item) => item.id === id)
  for (const language of ['de', 'en', 'ru'] as const) {
    const label = categoryLabel({ id: id ?? categoryId(-1), names }, language)
    // An update-introduced conflict must not block an unchanged field or unrelated work.
    if (previous !== undefined && normalizedLabel(label) === normalizedLabel(categoryLabel(previous, language))) continue
    if (categories.some((item) => item.id !== id && normalizedLabel(label) === normalizedLabel(categoryLabel(item, language)))) errors[language] = 'duplicate'
  }
  return errors
}

export class CategoryNamesError extends Error {
  readonly fields: CategoryNameErrors
  constructor(fields: CategoryNameErrors) { super('Invalid Category names.'); this.fields = fields }
}

export function cleanCategoryNames(names: CategoryNames): CategoryNames {
  return { de: names.de.trim().replace(/\s+/gu, ' '), en: names.en?.trim().replace(/\s+/gu, ' ') || undefined, ru: names.ru?.trim().replace(/\s+/gu, ' ') || undefined }
}

export function withCategoryNames(data: CategoryCatalogData | undefined, names: CategoryNames, id?: CategoryId, defaults = defaultCategories): CategoryCatalogData {
  const catalog = normalizeCategoryCatalog(data)
  const categories = resolveCategories(catalog, defaults)
  if (id !== undefined && !categories.some((item) => item.id === id)) throw new Error('Category unavailable.')
  const errors = validateCategoryNames(names, categories, id)
  if (Object.keys(errors).length > 0) throw new CategoryNamesError(errors)
  const nextId = id ?? categoryId(catalog.nextUserCategoryId)
  const cleanedNames = cleanCategoryNames(names)
  if (nextId < 0) return { ...catalog, userCategories: [...catalog.userCategories.filter((item) => item.id !== nextId), { id: nextId, names: cleanedNames }], nextUserCategoryId: id === undefined ? catalog.nextUserCategoryId - 1 : catalog.nextUserCategoryId }
  const builtin = defaults.find((item) => item.id === nextId)!
  const overrides = Object.fromEntries((['de', 'en', 'ru'] as const).filter((language) => cleanedNames[language] !== builtin.names[language]).map((language) => [language, cleanedNames[language] ?? '']))
  return { ...catalog, builtinNameOverrides: [...catalog.builtinNameOverrides.filter((item) => item.id !== nextId), { id: nextId, names: overrides }] }
}

export function effectiveCategoryIds(base: readonly CategoryId[] | undefined, additions: readonly CategoryId[] | undefined, exclusions: readonly CategoryId[] | undefined, categories: readonly CategoryData[]): CategoryId[] {
  const available = new Set(categories.map((item) => item.id))
  const excluded = new Set(exclusions)
  return normalizeCategoryIds([...(base ?? []), ...(additions ?? [])]).filter((id) => available.has(id) && !excluded.has(id))
}

export function matchesCategoryFilter(ids: readonly CategoryId[] | undefined, filter: CategoryFilter): boolean {
  if (!filter.categoryIds?.length && !filter.uncategorized) return true
  return (!!filter.uncategorized && !ids?.length) || (ids ?? []).some((id) => filter.categoryIds?.includes(id))
}
