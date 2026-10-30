import { useEffect } from 'react'

export function sessionShortcut(event: Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'shiftKey' | 'altKey' | 'metaKey' | 'repeat' | 'isComposing' | 'defaultPrevented'>): 'back' | 'next' | 'undo' | undefined {
  if (event.defaultPrevented || event.repeat || event.isComposing || event.altKey || event.metaKey) return undefined
  if (event.ctrlKey && !event.shiftKey && (event.code === 'KeyZ' || event.key.toLowerCase() === 'z')) return 'undo'
  if (!event.shiftKey || event.ctrlKey) return undefined
  if (event.key === 'ArrowLeft') return 'back'
  if (event.key === 'ArrowRight') return 'next'
  return undefined
}

export function useSessionShortcuts({ enabled, onBack, onNext, onUndo }: { enabled: boolean; onBack?: () => void; onNext?: () => void; onUndo?: () => void }) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (!enabled || event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"], [role="menu"], [role="menuitem"], [inert]')) return
      const action = sessionShortcut(event)
      const callback = action === 'back' ? onBack : action === 'next' ? onNext : action === 'undo' ? onUndo : undefined
      if (callback === undefined) return
      event.preventDefault()
      callback()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [enabled, onBack, onNext, onUndo])
}
