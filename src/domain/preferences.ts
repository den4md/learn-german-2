import { interfaceLanguages, sessionTypes } from './constants'
import type { InterfaceLanguage, SessionType } from './constants'
import { SessionSettings } from './session'
import type { SessionSettingsData } from './session'
import type { CategoryId } from './categories'

export type { InterfaceLanguage } from './constants'

export const sessionFinishDelays = [0, 2, 5, 10] as const
export type SessionFinishDelaySeconds = typeof sessionFinishDelays[number]
export const learningScoreThresholds = Array.from({ length: 20 }, (_, index) => index + 1)
export const defaultLearningScoreThreshold = 4
export const pronunciationRateValues = Array.from({ length: 16 }, (_, index) => (index + 5) / 10)
export interface PronunciationRates { normal: number; slow: number }
export const defaultPronunciationRates: PronunciationRates = { normal: 1, slow: 0.8 }
export const visualStyles = ['study', 'playful'] as const
export type VisualStyle = typeof visualStyles[number]
export const colourSchemes = ['light', 'dark', 'system'] as const
export type ColourScheme = typeof colourSchemes[number]
export const weekStartDays = [1, 2, 3, 4, 5, 6, 0] as const
export type WeekStartsOn = typeof weekStartDays[number]
export const dateFormats = ['auto', 'dd.MM.yyyy', 'dd/MM/yyyy', 'MM/dd/yyyy', 'yyyy-MM-dd', 'dd-MMM-yy'] as const
export const timeFormats = ['auto', 'HH:mm', 'HH:mm:ss', 'h:mm a', 'h:mm:ss a'] as const
export interface DateTimePreferences { dateFormat: typeof dateFormats[number]; timeFormat: typeof timeFormats[number]; timeZone: string }
export const defaultDateTimePreferences: DateTimePreferences = { dateFormat: 'auto', timeFormat: 'auto', timeZone: 'auto' }
export function validTimeZone(timeZone: unknown): timeZone is string {
  if (typeof timeZone !== 'string' || timeZone.length > 100) return false
  if (timeZone === 'auto') return true
  try { new Intl.DateTimeFormat(undefined, { timeZone }); return timeZone === 'UTC' || timeZone.includes('/') } catch { return false }
}

type SessionPresets = Partial<Record<SessionType, SessionSettingsData>>

function copyPresets(presets: SessionPresets): SessionPresets {
  const copy: SessionPresets = {}
  for (const type of Object.values(sessionTypes)) {
    const settings = presets[type]
    if (settings) copy[type] = SessionSettings.fromData(settings).toData()
  }
  return copy
}

export interface PreferencesData {
  lastSessionType?: SessionType
  sessionPresets?: SessionPresets
  weekStartsOn?: WeekStartsOn
  dateTime?: DateTimePreferences
  colourScheme?: ColourScheme
  visualStyle?: VisualStyle
  interfaceLanguage: InterfaceLanguage
  sessionFinishDelaySeconds?: SessionFinishDelaySeconds
  learningScoreThreshold?: number
  pronunciationRates?: PronunciationRates
}

export class Preferences {
  private readonly data: PreferencesData

  private constructor(data: PreferencesData) {
    this.data = data
  }

  static createEmpty(): Preferences {
    return new Preferences({ interfaceLanguage: interfaceLanguages.english, sessionFinishDelaySeconds: 5, learningScoreThreshold: defaultLearningScoreThreshold })
  }

  static fromData(data: PreferencesData): Preferences {
    data = { ...data }
    delete (data as PreferencesData & { showAchievements?: boolean }).showAchievements
    const seconds = data.sessionFinishDelaySeconds ?? 5
    const threshold = data.learningScoreThreshold ?? defaultLearningScoreThreshold
    return new Preferences({ ...data, ...(data.sessionPresets && { sessionPresets: copyPresets(data.sessionPresets) }), sessionFinishDelaySeconds: sessionFinishDelays.includes(seconds) ? seconds : 5, learningScoreThreshold: learningScoreThresholds.includes(threshold) ? threshold : defaultLearningScoreThreshold, pronunciationRates: { ...(isValidPronunciationRates(data.pronunciationRates) ? data.pronunciationRates : defaultPronunciationRates) } })
  }

  get lastSessionType(): SessionType {
    const type = this.data.lastSessionType
    return type && Object.values(sessionTypes).includes(type) ? type : sessionTypes.balancedDaily
  }

  get sessionPresets(): SessionPresets {
    return copyPresets(this.data.sessionPresets ?? {})
  }

  withSessionPreset(type: SessionType, settings: SessionSettingsData): Preferences {
    const sessionPresets = { ...this.data.sessionPresets, [type]: SessionSettings.fromData(settings).toData() }
    return new Preferences({ ...this.data, lastSessionType: type, sessionPresets })
  }

  withoutPresetCategory(id: CategoryId): Preferences {
    if (!this.data.sessionPresets) return this
    const sessionPresets = this.sessionPresets
    for (const settings of Object.values(sessionPresets)) {
      settings.categoryIds = settings.categoryIds?.filter(value => value !== id)
    }
    return new Preferences({ ...this.data, sessionPresets })
  }

  get interfaceLanguage(): InterfaceLanguage {
    return this.data.interfaceLanguage
  }

  get weekStartsOn(): WeekStartsOn {
    return weekStartDays.includes(this.data.weekStartsOn as WeekStartsOn) ? this.data.weekStartsOn! : 1
  }

  withWeekStartsOn(weekStartsOn: WeekStartsOn): Preferences {
    if (!weekStartDays.includes(weekStartsOn)) throw new Error('Choose a day of the week.')
    return new Preferences({ ...this.data, weekStartsOn })
  }

  get dateTime(): DateTimePreferences {
    const value = this.data.dateTime
    return {
      dateFormat: dateFormats.includes(value?.dateFormat as DateTimePreferences['dateFormat']) ? value!.dateFormat : 'auto',
      timeFormat: timeFormats.includes(value?.timeFormat as DateTimePreferences['timeFormat']) ? value!.timeFormat : 'auto',
      timeZone: validTimeZone(value?.timeZone) ? value.timeZone : 'auto',
    }
  }

  withDateTime(dateTime: DateTimePreferences): Preferences {
    if (!dateFormats.includes(dateTime.dateFormat) || !timeFormats.includes(dateTime.timeFormat) || !validTimeZone(dateTime.timeZone)) throw new Error('Choose supported date, time and time zone formats.')
    return new Preferences({ ...this.data, dateTime: { ...dateTime } })
  }

  get visualStyle(): VisualStyle { return visualStyles.includes(this.data.visualStyle as VisualStyle) ? this.data.visualStyle! : 'study' }

  get colourScheme(): ColourScheme { return colourSchemes.includes(this.data.colourScheme as ColourScheme) ? this.data.colourScheme! : 'system' }

  withColourScheme(colourScheme: ColourScheme): Preferences {
    if (!colourSchemes.includes(colourScheme)) throw new Error('Choose a supported colour scheme.')
    return new Preferences({ ...this.data, colourScheme })
  }

  withVisualStyle(visualStyle: VisualStyle): Preferences {
    if (!visualStyles.includes(visualStyle)) throw new Error('Choose a supported visual style.')
    return new Preferences({ ...this.data, visualStyle })
  }

  withInterfaceLanguage(interfaceLanguage: InterfaceLanguage): Preferences {
    return new Preferences({ ...this.data, interfaceLanguage })
  }

  get sessionFinishDelaySeconds(): SessionFinishDelaySeconds {
    return this.data.sessionFinishDelaySeconds ?? 5
  }

  withSessionFinishDelaySeconds(seconds: SessionFinishDelaySeconds): Preferences {
    if (!sessionFinishDelays.includes(seconds)) throw new Error('Choose a supported Session finishing delay.')
    return new Preferences({ ...this.data, sessionFinishDelaySeconds: seconds })
  }

  get learningScoreThreshold(): number {
    return this.data.learningScoreThreshold ?? defaultLearningScoreThreshold
  }

  withLearningScoreThreshold(threshold: number): Preferences {
    if (!learningScoreThresholds.includes(threshold)) throw new Error('Choose a whole-number Learning-score threshold from 1 to 20.')
    return new Preferences({ ...this.data, learningScoreThreshold: threshold })
  }

  toData(): PreferencesData {
    return { ...this.data, ...(this.data.sessionPresets && { sessionPresets: this.sessionPresets }), ...(this.data.dateTime ? { dateTime: this.dateTime } : {}), pronunciationRates: this.pronunciationRates }
  }

  get pronunciationRates(): PronunciationRates {
    return { ...(this.data.pronunciationRates ?? defaultPronunciationRates) }
  }

  withPronunciationRates(rates: PronunciationRates): Preferences {
    if (!isValidPronunciationRates(rates)) throw new Error('Choose pronunciation rates from 0.5 to 2.0 in steps of 0.1, with slow below normal.')
    return new Preferences({ ...this.data, pronunciationRates: { ...rates } })
  }
}

function isValidPronunciationRates(rates: PronunciationRates | undefined): rates is PronunciationRates {
  return rates != null && pronunciationRateValues.includes(rates.normal) && pronunciationRateValues.includes(rates.slow) && rates.slow < rates.normal
}
