import type { LearningData } from './learning-data'

// Derived from existing evidence. Revisiting or correcting an answer cannot mint rewards.
export function achievementProgress(data: LearningData) {
  const correct = data.vocabularyLearningRecords.reduce((total, record) => total + record.learningStatistics.correctAssessments, 0)
  const studyDays = data.dailyStreakHistory.days.filter((day) => day.status === 'valid').length
  return [
    { key: 'achievementFirstRecall' as const, value: correct, goal: 1 },
    { key: 'achievementHundredRecall' as const, value: correct, goal: 100 },
    { key: 'achievementSevenDays' as const, value: studyDays, goal: 7 },
  ]
}
