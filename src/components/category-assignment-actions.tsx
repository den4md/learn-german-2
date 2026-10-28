import { useRef, useState } from 'react'
import type { CategoryId } from '../domain/categories'
import type { LearningData } from '../domain/learning-data'
import type { VocabularyItemData } from '../domain/vocabulary'
import { useInterfaceLanguage } from '../i18n/interface-language-context'
import { CategoryChoices, CategoryNameForm, categoryButtonClass } from './categories'

export function CategoryAssignmentActions({ learningData, items, onSave, onSaved }: { learningData: LearningData; items: VocabularyItemData[]; onSave(data: LearningData): Promise<void>; onSaved(): void }) {
  const { t } = useInterfaceLanguage()
  const [ids, setIds] = useState<CategoryId[]>([])
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState(false)
  const pending = useRef(false)
  const categories = learningData.categories
  const selectedIds = ids.filter((id) => categories.some((category) => category.id === id))
  const apply = async (add: boolean) => {
    if (pending.current || items.length === 0 || selectedIds.length === 0) return
    pending.current = true
    setSaving(true)
    setFailed(false)
    setSaved(false)
    try { await onSave(learningData.withCategoryAssignments(items, selectedIds, add)); setSaved(true); onSaved() } catch { setFailed(true) } finally { pending.current = false; setSaving(false) }
  }
  return <div className="space-y-4">
    <fieldset className="min-w-0 space-y-4" disabled={saving || creating}>
      <legend className="mb-3 text-sm font-semibold text-slate-700">{t('categories')}</legend>
      <CategoryChoices categories={categories} selectedIds={selectedIds} onChange={(value) => { setIds(value); setSaved(false) }} />
      <div className="flex flex-wrap gap-3"><button className={categoryButtonClass} disabled={selectedIds.length === 0 || items.length === 0} onClick={() => void apply(true)} type="button">{t('addCategories')}</button><button className={categoryButtonClass} disabled={selectedIds.length === 0 || items.length === 0} onClick={() => void apply(false)} type="button">{t('removeCategories')}</button><button className={categoryButtonClass} disabled={items.length === 0} onClick={() => { setCreating(true); setSaved(false) }} type="button">{t('createCategory')}</button></div>
    </fieldset>
    {creating ? <CategoryNameForm categories={categories} onCancel={() => setCreating(false)} submitLabel={t('createAndAssignCategory').replace('{count}', String(items.length))} onSave={async (names) => { await onSave(learningData.createCategoryAndAssign(names, items)); setCreating(false); setSaved(true); onSaved() }} /> : null}
    {failed ? <p className="text-sm text-red-700" role="alert">{t('couldNotSaveChanges')}</p> : null}
    <p aria-live="polite" className="text-sm text-slate-600">{saving ? t('savingCategories') : saved ? t('categoryChangesSaved') : ''}</p>
  </div>
}
