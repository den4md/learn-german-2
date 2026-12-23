import assert from 'node:assert/strict'
import { sessionShortcut } from '../src/app/use-session-shortcuts'
import { SessionUndoHistory } from '../src/app/session-undo-history'
import { LearningData } from '../src/domain/learning-data'
import { Session, SessionSettings } from '../src/domain/session'
import { sessionId, vocabularyItemId } from '../src/domain/identifiers'
import { recallSelfAssessments, sessionTypes, wordStates } from '../src/domain/constants'
import { VocabularyItem } from '../src/domain/vocabulary'

const now = '2026-10-29T12:00:00.000Z'
const ids = [1, 2, 3, 4, 5].map(vocabularyItemId)
const settings = SessionSettings.fromData({ ...SessionSettings.createDefault().toData(), itemLimit: 5 })
const start = (id = 'shortcuts') => LearningData.createEmpty().startSession(Session.start(sessionId(id), sessionTypes.learning, settings, ids, now))
const key = { key: 'ArrowLeft', code: 'ArrowLeft', shiftKey: true, ctrlKey: false, altKey: false, metaKey: false, repeat: false, isComposing: false, defaultPrevented: false }
assert.equal(sessionShortcut(key), 'back')
assert.equal(sessionShortcut({ ...key, key: 'ArrowRight' }), 'next')
assert.equal(sessionShortcut({ ...key, key: 'z', code: 'KeyZ', shiftKey: false, ctrlKey: true }), 'undo')
assert.equal(sessionShortcut({ ...key, key: 'я', code: 'KeyZ', shiftKey: false, ctrlKey: true }), 'undo')
for (const blocked of [{ repeat: true }, { isComposing: true }, { defaultPrevented: true }, { altKey: true }, { metaKey: true }, { ctrlKey: true }, { shiftKey: false }]) {
  assert.equal(sessionShortcut({ ...key, ...blocked }), undefined)
}
assert.equal(sessionShortcut({ ...key, key: 'z', code: 'KeyZ', ctrlKey: true }), undefined, 'Ctrl+Shift+Z is not undo')

const history = new SessionUndoHistory()
let data = start()
assert.equal(history.undo(data), undefined)
for (let index = 0; index < 5; index++) {
  data = data.showActiveSessionEntry(index, now).revealActiveSessionEntry(index, now)
  history.record(data, index)
  data = data.assessActiveSessionEntry(index, recallSelfAssessments.correct, now)
}
assert.equal(data.activeSession!.isComplete, true)
assert.notDeepEqual(data.dailyStreakHistory.toData(), LearningData.createEmpty().dailyStreakHistory.toData())
let restored = history.undo(data)!
assert.equal(restored.entryIndex, 4)
assert.equal(restored.learningData.activeSession!.isComplete, false)
assert.equal(restored.learningData.activeSession!.entries[4]!.selfAssessment, undefined)
assert.equal(restored.learningData.vocabularyLearningRecords.find(record => record.vocabularyItemId === ids[4])!.learningStatistics.correctAssessments, 0)
assert.deepEqual(restored.learningData.dailyStreakHistory.toData(), LearningData.createEmpty().dailyStreakHistory.toData())
assert.equal(history.canUndo, true)

// Reveal, manual decisions and favourites restore their full before-state.
const item = VocabularyItem.fromData({ id: ids[0]!, level: 'A1', nominative: 'das Haus', translations: ['дом'] }).toData()
const before = start().showActiveSessionEntry(0, now)
for (const change of [
  (data: LearningData) => data.revealActiveSessionEntry(0, now),
  (data: LearningData) => data.revealActiveSessionEntry(0, now).manuallySetActiveSessionEntryWordState(0, wordStates.excluded, now),
  (data: LearningData) => data.withVocabularyItemFavouriteStatus(ids[0]!, true),
]) {
  history.clear()
  history.record(before, 0)
  restored = history.undo(change(before))!
  assert.deepEqual(restored.learningData.toData(), before.toData())
  assert.equal(history.canUndo, false)
}
const typedSettings = SessionSettings.fromData({ ...settings.toData(), exerciseMode: 'typing-german' })
const typed = LearningData.createEmpty().startSession(Session.start(sessionId('typed'), sessionTypes.learning, typedSettings, ids, now)).showActiveSessionEntry(0, now)
const answered = typed.submitActiveTypedAnswer(0, 'das Haus', item, now)
history.record(answered, 0)
assert.deepEqual(history.undo(answered.assessActiveSessionEntry(0, 'incorrect', now))!.learningData.toData(), answered.toData(), 'Undoing a grade correction preserves the submitted answer')
const choiceSettings = SessionSettings.fromData({ ...settings.toData(), exerciseMode: 'multiple-choice' })
const choice = LearningData.createEmpty().startSession(Session.start(sessionId('choice'), sessionTypes.learning, choiceSettings, ids, now))
  .showActiveSessionEntry(0, now).prepareActiveMultipleChoice(0, item, [item, { ...item, id: ids[1]!, nominative: 'der Hund', translations: ['собака'] }])
const answeredChoice = choice.submitActiveMultipleChoice(0, 0, now)
history.record(answeredChoice, 0)
assert.deepEqual(history.undo(answeredChoice.withVocabularyItemFavouriteStatus(ids[0]!, true))!.learningData.toData(), answeredChoice.toData(), 'Undoing a favourite keeps the submitted choice')
history.record(before, 0)
assert.equal(history.undo(start('another-session')), undefined)
assert.equal(history.canUndo, false)
history.record(before, 0)
assert.equal(history.undo(before.endActiveSession(now)), undefined)
history.record(before, 0)
history.clear()
assert.equal(history.undo(before), undefined, 'Replacement or unrelated edits invalidate undo')
console.log('Session shortcuts verified: exact modifiers, IME/repeat guards, keyboard layouts, full answer/statistics/streak restoration, exercise modes and session isolation.')
