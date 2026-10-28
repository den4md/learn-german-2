import assert from 'node:assert/strict'
import { LearningData } from '../src/domain/learning-data'
import { Preferences } from '../src/domain/preferences'
import { parseCloudDataDocument } from '../src/storage/google-drive-copy-store'
import { createEmptyDataDocument } from '../src/domain/data-document'
import { documentId } from '../src/domain/identifiers'

const initial = LearningData.createEmpty()
for (const style of ['study', 'playful'] as const) {
  const changed = initial.withPreferences(initial.preferences.withVisualStyle(style))
  const document = { ...createEmptyDataDocument(documentId('styles'), new Date().toISOString()), learningData: changed.toData() }
  const refreshed = LearningData.fromData(parseCloudDataDocument(JSON.parse(JSON.stringify(document))).learningData)
  assert.equal(refreshed.preferences.visualStyle, style)
  assert.deepEqual({ ...refreshed.toData(), preferences: undefined }, { ...initial.toData(), preferences: undefined })
  assert.equal(refreshed.preferences.learningScoreThreshold, initial.preferences.learningScoreThreshold)
}
assert.equal(Preferences.fromData({ interfaceLanguage: 'en' }).visualStyle, 'study')
assert.equal(Preferences.fromData({ interfaceLanguage: 'en', visualStyle: 'future' as 'study' }).visualStyle, 'study')
console.log('PASS: both visual styles survive local/cloud normalization without changing learning data; legacy and unknown styles use Study')
