import { useMemo, useRef, useState } from 'react'
import { categoryLabel, categoryNameConflicts, defaultCategories } from '../domain/categories'
import type { CategoryData, CategoryId } from '../domain/categories'
import type { LearningData } from '../domain/learning-data'
import { DefaultVocabularySet, resolveVocabularyItems } from '../domain/vocabulary'
import { useDefaultVocabularySet } from '../default-vocabulary-set/use-default-vocabulary-set'
import { CategoryNameForm, categoryButtonClass } from '../components/categories'
import { PopupMenu } from '../components/popup-menu'
import { useAppPopup } from '../components/app-popup'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

export function CategoriesView({ learningData, onSave, onOpenWords }: { learningData: LearningData; onSave(data: LearningData): Promise<void>; onOpenWords(id: CategoryId): void }) {
  const { t, interfaceLanguage } = useInterfaceLanguage()
  const { confirmAction, showError } = useAppPopup()
  const { defaultVocabularySet, hasLoadError } = useDefaultVocabularySet()
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<CategoryData | 'new'>()
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const categories = learningData.categories
  const counts = useMemo(() => {
    const values = new Map<CategoryId, number>()
    for (const item of resolveVocabularyItems(defaultVocabularySet ?? DefaultVocabularySet.fromItems([]), learningData.userAddedVocabularyItems, learningData.vocabularyLearningRecords, learningData.categories)) {
      for (const id of item.toData().categoryIds ?? []) values.set(id, (values.get(id) ?? 0) + 1)
    }
    return values
  }, [defaultVocabularySet, learningData])
  const remove = async (category: CategoryData) => {
    if (pending.current || defaultVocabularySet === undefined) return
    if (!await confirmAction({ title: t('deleteCategory'), description: t('deleteCategoryConfirmation').replace('{name}', categoryLabel(category, interfaceLanguage)).replace('{count}', String(counts.get(category.id) ?? 0)), actionLabel: t('deleteCategory'), cancelLabel: t('cancel'), destructive: true })) return
    pending.current = true
    setSaving(true)
    try { await onSave(learningData.withoutCategory(category.id)) } catch { showError({ title: t('couldNotSaveChangesTitle'), description: t('couldNotSaveChanges'), actionLabel: t('ok') }) } finally { pending.current = false; setSaving(false) }
  }
  const items = categories.filter((category) => Object.values(category.names).some((name) => name?.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())))
  return <section className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8" aria-busy={saving}>
    <div className="flex flex-wrap items-center justify-between gap-3"><h2 className="text-2xl font-bold text-slate-950">{t('categories')}</h2><button className={categoryButtonClass} disabled={saving} onClick={() => setEditing('new')} type="button">{t('createCategory')}</button></div>
    {editing ? <CategoryNameForm key={editing === 'new' ? 'new' : editing.id} categories={categories} category={editing === 'new' ? undefined : editing} builtin={editing === 'new' ? undefined : defaultCategories.find((item) => item.id === editing.id)} onCancel={() => setEditing(undefined)} onSave={async (names) => { await onSave(learningData.withCategoryNames(names, editing === 'new' ? undefined : editing.id)); setEditing(undefined) }} /> : null}
    <label className="grid gap-2 text-sm font-semibold text-slate-700">{t('searchCategories')}<input className="rounded-xl border border-slate-300 px-3 py-2.5 font-normal outline-none focus:border-blue-600 focus:ring-4 focus:ring-blue-100" onChange={(event) => setQuery(event.target.value)} type="search" value={query} /></label>
    {defaultVocabularySet === undefined ? <p className="text-sm text-slate-600">{t(hasLoadError ? 'couldNotLoadVocabulary' : 'loadingVocabulary')}</p> : null}
    {items.length === 0 ? <p className="text-slate-600">{t(categories.length === 0 ? 'noCategories' : 'noCategoryMatches')}</p> : <ul className="divide-y divide-slate-100">{items.map((category) => <li className="flex min-w-0 items-center justify-between gap-4 py-4" key={category.id}>
      <div className="min-w-0"><p className="font-semibold text-slate-950 wrap-anywhere">{categoryLabel(category, interfaceLanguage)}</p><p className="mt-1 text-sm text-slate-600">{defaultVocabularySet === undefined ? '…' : counts.get(category.id) ?? 0} · {t('categoryWords')}</p>{categoryNameConflicts(categories, category.id).length > 0 ? <p className="mt-2 text-sm text-amber-800">{t('categoryNameConflict')} · {t(category.id > 0 ? 'builtinCategory' : 'userCategory')} ({category.id})</p> : null}</div>
      <PopupMenu triggerAriaLabel={t('moreActions')} triggerContent={<span aria-hidden="true">•••</span>} triggerClassName="card-action text-slate-700" menuAriaLabel={t('moreActions')} menuClassName="absolute right-0 z-10 mt-2 grid w-56 gap-1 rounded-xl border border-slate-200 bg-white p-2 shadow-lg">{(close) => <>{([{ key: 'openCategoryWords', run: () => onOpenWords(category.id) }, { key: 'renameCategory', run: () => setEditing(category) }, { key: 'deleteCategory', run: () => void remove(category) }] as const).map(({ key, run }) => <button className="rounded-lg px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-4 focus:ring-blue-100" disabled={saving || key === 'deleteCategory' && defaultVocabularySet === undefined} key={key} onClick={() => { close(); run() }} role="menuitem" type="button">{t(key)}</button>)}</>}</PopupMenu>
    </li>)}</ul>}
  </section>
}
