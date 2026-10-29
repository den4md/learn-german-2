import type { LearningData } from '../domain/learning-data'
import { achievementProgress } from '../domain/achievements'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

export function Achievements({ learningData }: { learningData: LearningData }) {
  const { t } = useInterfaceLanguage()
  if (!learningData.preferences.showAchievements) return null
  return <section aria-labelledby="achievements-heading" className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8">
    <h2 className="text-xl font-bold text-slate-950" id="achievements-heading">{t('achievements')}</h2>
    <ul className="mt-4 flex flex-wrap gap-3">{achievementProgress(learningData).map(({ key, value, goal }) => <li className="achievement rounded-xl border border-slate-200 px-4 py-3" data-earned={value >= goal} key={key}>
      <span className="block font-semibold text-slate-950">{t(key)}</span>
      <span className="mt-1 block text-sm text-slate-600">{value >= goal ? t('achievementReached') : `${value} / ${goal}`}</span>
    </li>)}</ul>
  </section>
}
