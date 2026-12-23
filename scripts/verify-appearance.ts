import assert from 'node:assert/strict'
import { LearningData } from '../src/domain/learning-data'
import { Preferences } from '../src/domain/preferences'
import { parseCloudDataDocument } from '../src/storage/google-drive-copy-store'
import { createEmptyDataDocument } from '../src/domain/data-document'
import { documentId } from '../src/domain/identifiers'

const empty = LearningData.createEmpty()
for (const style of ['study', 'playful'] as const) for (const scheme of ['light', 'dark', 'system'] as const) {
  const preferences = empty.preferences.withVisualStyle(style).withColourScheme(scheme)
  const changed = empty.withPreferences(preferences)
  const doc = { ...createEmptyDataDocument(documentId('appearance'), new Date().toISOString()), learningData: changed.toData() }
  Object.assign(doc.learningData.preferences, { showAchievements: true }) // Legacy settings must still load.
  const restored = LearningData.fromData(parseCloudDataDocument(JSON.parse(JSON.stringify(doc))).learningData)
  assert.equal('showAchievements' in restored.preferences.toData(), false)
  assert.equal(restored.preferences.visualStyle, style)
  assert.equal(restored.preferences.colourScheme, scheme)
  assert.deepEqual({ ...restored.toData(), preferences: undefined }, { ...empty.toData(), preferences: undefined })
}
assert.equal(Preferences.fromData({ interfaceLanguage: 'en' }).colourScheme, 'system')
assert.equal(Preferences.fromData({ interfaceLanguage: 'en', colourScheme: 'future' as 'light' }).colourScheme, 'system')
assert.throws(() => empty.preferences.withColourScheme('future' as 'light'))
console.log('PASS: six style/scheme combinations survive cloud normalization with legacy preferences')
