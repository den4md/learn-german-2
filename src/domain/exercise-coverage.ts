import { cardSides, exerciseModes } from './constants'
import type { CardSide, ExerciseMode } from './constants'
import type { SessionEntryData, SessionSettingsData } from './session'

// Deliberate policy: adding a future exercise does not silently add a new gate.
export const requiredExercisePasses = [
  'flashcards:de', 'flashcards:ru',
  'typing-german:de', 'typing-german:ru',
  'multiple-choice:de', 'multiple-choice:ru',
] as const
export type ExercisePass = typeof requiredExercisePasses[number]

export function normalizeExercisePasses(passes: readonly string[] | undefined): ExercisePass[] {
  return requiredExercisePasses.filter(pass => passes?.includes(pass))
}

export function exercisePass(mode: ExerciseMode = exerciseModes.flashcards, promptSide: CardSide = cardSides.german): ExercisePass {
  return `${mode}:${promptSide}`
}

export function hasCompleteExerciseCoverage(passes: readonly ExercisePass[] | undefined): boolean {
  return requiredExercisePasses.every(pass => passes?.includes(pass))
}

export function completedExercise(entry: SessionEntryData, settings: SessionSettingsData): boolean {
  if (settings.exerciseMode === exerciseModes.typingGerman) {
    const answer = entry.typedAnswer
    const language = settings.firstCardSide === cardSides.german ? cardSides.russian : cardSides.german
    return answer !== undefined && (answer.language ?? cardSides.german) === language && answer.verdict !== 'revealed' && answer.input.trim() !== ''
  }
  if (settings.exerciseMode === exerciseModes.multipleChoice) {
    const question = entry.multipleChoice
    return question !== undefined && question.promptSide === settings.firstCardSide && question.options.length >= 2 && question.verdict !== undefined && question.verdict !== 'revealed' && question.selectedOptionIndex !== undefined
  }
  return true
}
