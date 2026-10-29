import assert from 'node:assert/strict'
import { LearningData } from '../src/domain/learning-data'
import { Preferences } from '../src/domain/preferences'
import { achievementProgress } from '../src/domain/achievements'
import { parseCloudDataDocument } from '../src/storage/google-drive-copy-store'
import { createEmptyDataDocument } from '../src/domain/data-document'
import { documentId, vocabularyItemId } from '../src/domain/identifiers'
import { VocabularyLearningRecord } from '../src/domain/vocabulary'

const empty = LearningData.createEmpty()
for (const style of ['study', 'playful'] as const) for (const scheme of ['light', 'dark', 'system'] as const) {
  const preferences = empty.preferences.withVisualStyle(style).withColourScheme(scheme).withAchievements(true)
  const changed = empty.withPreferences(preferences)
  const doc = { ...createEmptyDataDocument(documentId('appearance'), new Date().toISOString()), learningData: changed.toData() }
  const restored = LearningData.fromData(parseCloudDataDocument(JSON.parse(JSON.stringify(doc))).learningData)
  assert.equal(restored.preferences.visualStyle, style)
  assert.equal(restored.preferences.colourScheme, scheme)
  assert.equal(restored.preferences.showAchievements, true)
  assert.deepEqual({ ...restored.toData(), preferences: undefined }, { ...empty.toData(), preferences: undefined })
}
assert.equal(Preferences.fromData({ interfaceLanguage: 'en' }).colourScheme, 'system')
assert.equal(Preferences.fromData({ interfaceLanguage: 'en', colourScheme: 'future' as 'light' }).colourScheme, 'system')
assert.equal(empty.preferences.showAchievements, false)
assert.throws(() => empty.preferences.withColourScheme('future' as 'light'))
let data = empty.withVocabularyLearningRecord(VocabularyLearningRecord.createNew(vocabularyItemId(1)).withSessionAssessmentStatistics('correct'))
assert.equal(achievementProgress(data)[0].value, 1)
assert.equal(achievementProgress(data)[1].value, 1)
data = data.withVocabularyLearningRecord(data.vocabularyLearningRecords[0].withSessionAssessmentStatistics('incorrect', 'correct'))
assert.equal(achievementProgress(data)[0].value, 0)
assert.equal(achievementProgress(data)[2].value, 0)
console.log('PASS: six style/scheme combinations survive cloud normalization; defaults and achievements preserve learning rules and corrected statistics')
