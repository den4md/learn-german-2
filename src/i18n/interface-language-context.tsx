import { createContext, useContext } from 'react'
import type { PropsWithChildren } from 'react'
import type { InterfaceLanguage } from '../domain/preferences'
import { defaultDateTimePreferences } from '../domain/preferences'
import type { DateTimePreferences, Preferences, WeekStartsOn } from '../domain/preferences'
import { formatDate, formatDateTime, formatTime } from '../domain/date-time-format'
import { messages } from './messages'
import type { MessageKey } from './messages'

interface InterfaceLanguageContextValue {
  interfaceLanguage: InterfaceLanguage
  setInterfaceLanguage(interfaceLanguage: InterfaceLanguage): void
  t(messageKey: MessageKey): string
  formatDate(timestamp: string, calendarDate?: boolean): string
  formatTime(timestamp: string): string
  formatDateTime(timestamp: string): string
  dateTime: DateTimePreferences
  weekStartsOn: WeekStartsOn
}

const InterfaceLanguageContext = createContext<InterfaceLanguageContextValue | undefined>(undefined)

interface InterfaceLanguageProviderProps extends PropsWithChildren {
  preferences?: Preferences
  interfaceLanguage: InterfaceLanguage
  setInterfaceLanguage(interfaceLanguage: InterfaceLanguage): void
}

export function InterfaceLanguageProvider({
  interfaceLanguage,
  setInterfaceLanguage,
  children,
  preferences,
}: InterfaceLanguageProviderProps) {
  const dateTime = preferences?.dateTime ?? defaultDateTimePreferences
  return (
    <InterfaceLanguageContext.Provider
      value={{
        interfaceLanguage,
        dateTime,
        weekStartsOn: preferences?.weekStartsOn ?? 1,
        setInterfaceLanguage,
        t: (messageKey) => messages[interfaceLanguage][messageKey],
        formatDate: (timestamp, calendarDate = false) => formatDate(timestamp, calendarDate ? { ...dateTime, timeZone: 'UTC' } : dateTime, interfaceLanguage),
        formatTime: (timestamp) => formatTime(timestamp, dateTime),
        formatDateTime: (timestamp) => formatDateTime(timestamp, dateTime, interfaceLanguage),
      }}
    >
      {children}
    </InterfaceLanguageContext.Provider>
  )
}

export function useInterfaceLanguage(): InterfaceLanguageContextValue {
  const context = useContext(InterfaceLanguageContext)

  if (context === undefined) {
    throw new Error('useInterfaceLanguage must be used inside InterfaceLanguageProvider')
  }

  return context
}
