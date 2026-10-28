import { createContext, useContext, useId, useRef, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { categoryLabel, CategoryNamesError, validateCategoryNames } from '../domain/categories'
import type { CategoryData, CategoryFilter, CategoryId, CategoryNameErrors, CategoryNames } from '../domain/categories'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

const CategoryContext = createContext<readonly CategoryData[]>([])
export function CategoryProvider({ categories, children }: PropsWithChildren<{ categories: readonly CategoryData[] }>) {
  return <CategoryContext.Provider value={categories}>{children}</CategoryContext.Provider>
}

export function CategoryTags({ ids = [] }: { ids?: CategoryId[] }) {
  const categories = useContext(CategoryContext)
  const { interfaceLanguage, t } = useInterfaceLanguage()
  const [expanded, setExpanded] = useState(false)
  const items = ids.flatMap((id) => categories.find((item) => item.id === id) ?? [])
  if (items.length === 0) return null
  return <div className="mt-3 flex flex-wrap items-center gap-2">
    {(expanded ? items : items.slice(0, 2)).map((item) => <span className="max-w-full rounded-md bg-slate-100 px-2 py-1 text-xs text-slate-700 wrap-anywhere" key={item.id}>{categoryLabel(item, interfaceLanguage)}</span>)}
    {items.length > 2 ? <button aria-expanded={expanded} className="rounded text-xs font-semibold text-blue-700 underline focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={() => setExpanded(!expanded)} type="button">{expanded ? t('showLess') : t('moreCategories').replace('{count}', String(items.length - 2))}</button> : null}
  </div>
}

export function CategoryChoices({ categories, selectedIds, onChange }: { categories: readonly CategoryData[]; selectedIds: CategoryId[]; onChange(ids: CategoryId[]): void }) {
  const { interfaceLanguage } = useInterfaceLanguage()
  return <div className="flex flex-wrap gap-x-5 gap-y-3">{categories.map((category) => <label className="flex min-w-0 items-center gap-2 text-sm text-slate-700 wrap-anywhere" key={category.id}><input checked={selectedIds.includes(category.id)} onChange={() => onChange(selectedIds.includes(category.id) ? selectedIds.filter((id) => id !== category.id) : [...selectedIds, category.id])} type="checkbox" />{categoryLabel(category, interfaceLanguage)}</label>)}</div>
}

export function CategoryFilterControls({ categories, value, onChange }: { categories: readonly CategoryData[]; value: CategoryFilter; onChange(value: CategoryFilter): void }) {
  const { t } = useInterfaceLanguage()
  const missingIds = (value.categoryIds ?? []).filter((id) => !categories.some((category) => category.id === id))
  return <fieldset className="space-y-3"><legend className="mb-3 text-sm font-semibold text-slate-700">{t('categories')}</legend>
    <CategoryChoices categories={categories} selectedIds={value.categoryIds ?? []} onChange={(categoryIds) => onChange({ ...value, categoryIds })} />
    <label className="flex items-center gap-2 text-sm text-slate-700"><input checked={value.uncategorized ?? false} onChange={(event) => onChange({ ...value, uncategorized: event.target.checked })} type="checkbox" />{t('uncategorized')}</label>
    {missingIds.map((id) => <button className="rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-sm text-amber-900 focus:outline-none focus:ring-4 focus:ring-blue-100" key={id} onClick={() => onChange({ ...value, categoryIds: value.categoryIds?.filter((value) => value !== id) })} type="button">{t('unavailableCategory')} ({id}) ×</button>)}
  </fieldset>
}

export const categoryButtonClass = 'rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 active:translate-y-px focus:outline-none focus:ring-4 focus:ring-blue-100'

export function CategoryNameForm({ categories, category, builtin, submitLabel, onSave, onCancel }: { categories: readonly CategoryData[]; category?: CategoryData; builtin?: CategoryData; submitLabel?: string; onSave(names: CategoryNames): Promise<void>; onCancel(): void }) {
  const { t } = useInterfaceLanguage()
  const [names, setNames] = useState<CategoryNames>(category?.names ?? { de: '' })
  const [errors, setErrors] = useState<CategoryNameErrors>({})
  const [saveFailed, setSaveFailed] = useState(false)
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const formId = useId()
  const [expanded, setExpanded] = useState(false)
  const field = (language: 'de' | 'en' | 'ru') => <div key={language}>
    <label className="grid gap-2 text-sm font-semibold text-slate-700" htmlFor={`${formId}-${language}`}>{language.toUpperCase()}{language === 'de' ? ' *' : ''}
      <input aria-describedby={errors[language] ? `${formId}-${language}-error` : undefined} aria-invalid={!!errors[language]} className="min-w-0 rounded-xl border border-slate-300 px-3 py-2.5 font-normal text-slate-950 outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" id={`${formId}-${language}`} lang={language} onChange={(event) => setNames({ ...names, [language]: event.target.value })} value={names[language] ?? ''} />
    </label>
    {errors[language] ? <p className="mt-2 text-sm text-red-700" id={`${formId}-${language}-error`}>{t(errors[language] === 'required' ? 'categoryGermanRequired' : 'categoryNameDuplicate')}</p> : null}
    {builtin ? <button className="mt-2 text-sm font-semibold text-blue-700 underline focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={() => setNames({ ...names, [language]: builtin.names[language] })} type="button">{t('resetCategoryName')}</button> : null}
  </div>
  const save = async () => {
    if (pending.current) return
    const fields = validateCategoryNames(names, categories, category?.id)
    setErrors(fields)
    if (Object.keys(fields).length > 0) { if (fields.en || fields.ru) setExpanded(true); return }
    pending.current = true
    setSaving(true)
    setSaveFailed(false)
    try { await onSave(names) } catch (error) {
      if (error instanceof CategoryNamesError) { setErrors(error.fields); setExpanded(true) } else setSaveFailed(true)
    } finally { pending.current = false; setSaving(false) }
  }
  return <form className="space-y-4 rounded-xl border border-slate-200 bg-slate-50 p-4" noValidate onSubmit={(event) => { event.preventDefault(); void save() }}>
    <fieldset className="min-w-0 space-y-4" disabled={saving}>
      <legend className="mb-4 font-semibold text-slate-950">{t(category === undefined ? 'createCategory' : 'renameCategory')}</legend>
      {field('de')}
      <button aria-expanded={expanded} className="text-sm font-semibold text-blue-700 underline focus:outline-none focus:ring-4 focus:ring-blue-100" onClick={() => setExpanded(!expanded)} type="button">{t('categoryTranslations')}</button>
      {expanded ? <div className="grid gap-4 sm:grid-cols-2">{field('en')}{field('ru')}</div> : null}
      {saveFailed ? <p className="text-sm text-red-700" role="alert">{t('couldNotSaveChanges')}</p> : null}
      <div className="flex flex-wrap gap-3"><button className={categoryButtonClass} type="submit">{saving ? t('savingCategories') : submitLabel ?? t('saveChanges')}</button><button className={categoryButtonClass} onClick={onCancel} type="button">{t('cancel')}</button></div>
    </fieldset>
  </form>
}
