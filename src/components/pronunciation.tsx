import { createContext, useContext, useEffect, useMemo, useState } from 'react'
import type { PropsWithChildren } from 'react'
import { Pronunciation } from '../app/pronunciation'
import type { SpeechPlayback } from '../app/pronunciation'
import { BrowserSpeechPlayback } from '../app/browser-speech-playback'
import type { PronunciationRates } from '../domain/preferences'
import { useInterfaceLanguage } from '../i18n/interface-language-context'

interface PronunciationContextValue {
  available: boolean
  playingText: string | undefined
  play(text: string): void
  stop(): void
  reset(): void
}

const PronunciationContext = createContext<PronunciationContextValue | undefined>(undefined)

export function PronunciationProvider({ scope, rates, speech, children }: PropsWithChildren<{ scope: string; rates: PronunciationRates; speech?: SpeechPlayback }>) {
  const browserSpeech = useMemo(() => speech ?? new BrowserSpeechPlayback(typeof speechSynthesis === 'undefined' ? undefined : speechSynthesis), [speech])
  const [available, setAvailable] = useState(browserSpeech.available)
  const [playingText, setPlayingText] = useState<string>()
  const pronunciation = useMemo(() => new Pronunciation(browserSpeech, setPlayingText), [browserSpeech, scope])

  useEffect(() => {
    const update = () => setAvailable(browserSpeech.available)
    const unsubscribe = browserSpeech.subscribe(update)
    update()
    return unsubscribe
  }, [browserSpeech])
  useEffect(() => () => pronunciation.stop(), [pronunciation])
  const stop = useMemo(() => () => pronunciation.stop(), [pronunciation])
  const reset = useMemo(() => () => pronunciation.reset(), [pronunciation])

  return <PronunciationContext.Provider value={{ available, playingText, play: (text) => pronunciation.play(text, rates), stop, reset }}>{children}</PronunciationContext.Provider>
}

export function usePronunciation(): PronunciationContextValue {
  const context = useContext(PronunciationContext)
  if (context === undefined) throw new Error('Pronunciation needs a page PronunciationProvider.')
  return context
}

export function PronunciationButton({ text, size = 'compact' }: { text: string; size?: 'compact' | 'session' }) {
  const { t } = useInterfaceLanguage()
  const { available, playingText, play } = usePronunciation()
  const label = `${t('pronounce')}: ${text}`
  return <button aria-label={label} className={`inline-flex shrink-0 items-center justify-center rounded-lg border text-blue-700 transition-colors hover:bg-blue-50 active:translate-y-px focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-100 disabled:cursor-not-allowed disabled:opacity-35 ${size === 'session' ? 'size-11' : 'size-8'} ${playingText === text ? 'border-blue-400 bg-blue-50' : 'border-transparent'}`} disabled={!available || !text.trim()} onClick={(event) => { event.stopPropagation(); play(text) }} title={label} type="button">
    <SpeakerIcon size={size} />
  </button>
}

export function SpeakerIcon({ size }: { size: 'compact' | 'session' }) {
  return <>
    {/* Radix Icons speaker-loud; MIT license in /radix-icons-LICENSE.txt. */}
    <svg aria-hidden="true" className={size === 'session' ? 'size-6 max-sm:size-[16.8px]' : 'size-4 max-sm:size-[11.2px]'} fill="none" viewBox="0 0 15 15"><path d="M7.00195 1.06561C7.14436 0.984293 7.3197 0.977587 7.46973 1.05096C7.64126 1.13486 7.75 1.30922 7.75 1.50018V13.5002C7.75 13.6911 7.64126 13.8655 7.46973 13.9494C7.29823 14.0333 7.09409 14.0119 6.94336 13.8947L3.22168 11.0002H1.5C0.723336 11.0002 0.0846095 10.4099 0.0078125 9.6535L0 9.50018V5.50018C1.61064e-06 4.67175 0.671574 4.00018 1.5 4.00018H3.22168L6.94336 1.10565L7.00195 1.06561ZM12.1152 1.38397C12.2838 1.24147 12.536 1.26242 12.6787 1.43084L12.9473 1.76287C15.5508 5.13386 15.5507 9.86645 12.9473 13.2375L12.6787 13.5695L12.6201 13.6262C12.4739 13.7409 12.2627 13.741 12.1152 13.6164C11.9679 13.4915 11.9324 13.2824 12.0215 13.1193L12.0684 13.0529L12.3135 12.7492C14.6948 9.66597 14.6955 5.33554 12.3145 2.25213L12.0684 1.94744L12.0225 1.88104C11.933 1.71785 11.9677 1.50896 12.1152 1.38397ZM3.7002 4.89471C3.61243 4.96297 3.50377 5.00018 3.39258 5.00018H1.5C1.22386 5.00018 1 5.22404 1 5.50018V9.50018L1.00977 9.60077C1.05629 9.82873 1.25829 10.0002 1.5 10.0002H3.39258L3.47559 10.007C3.55692 10.0207 3.63442 10.0545 3.7002 10.1056L6.75 12.4777V2.52166L3.7002 4.89471ZM10.2783 3.84784C10.4391 3.74098 10.6493 3.76591 10.7812 3.89666L10.833 3.95916L10.9629 4.16229C12.2548 6.27291 12.2112 8.96969 10.833 11.0412C10.7106 11.2248 10.4621 11.2747 10.2783 11.1525C10.0945 11.0302 10.0448 10.7817 10.167 10.5978C11.3724 8.78616 11.4094 6.42521 10.2793 4.57928L10.166 4.40252L10.1289 4.33123C10.059 4.15884 10.1174 3.9549 10.2783 3.84784Z" fill="currentColor" /></svg>
  </>
}
