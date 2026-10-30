import type { LearningData } from '../domain/learning-data'

/** Transient session actions. Navigation and automatic card preparation are not actions. */
export class SessionUndoHistory {
  private actions: { learningData: LearningData; entryIndex: number }[] = []

  get canUndo(): boolean { return this.actions.length > 0 }

  record(learningData: LearningData, entryIndex: number): void {
    if (learningData.activeSession === undefined) return
    if (this.actions.at(-1)?.learningData.activeSession?.id !== learningData.activeSession.id) this.clear()
    this.actions.push({ learningData, entryIndex })
    if (this.actions.length > 50) this.actions.shift()
  }

  undo(current: LearningData): { learningData: LearningData; entryIndex: number } | undefined {
    if (current.activeSession === undefined || this.actions.at(-1)?.learningData.activeSession?.id !== current.activeSession.id) {
      this.clear()
      return undefined
    }
    return this.actions.pop()
  }

  clear(): void { this.actions = [] }
}
