import { playThemeToggleClick } from './themeClickSound'

export function playCreateEventClick(event) {
  const target = event.target
  if (!target?.closest || target.closest('[inert], .theme-btn')) return
  const control = target.closest(
    'button, summary, [role="button"], [role="option"], input[type="checkbox"], input[type="radio"]',
  )
  const selection = event.type === 'change' && target.matches('select')
  if (event.type === 'change' ? !selection : !control) return
  if ((control || target).matches(':disabled, [aria-disabled="true"]')) return
  if (
    target.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select') &&
    !selection
  )
    return
  try {
    playThemeToggleClick()
  } catch {
    // Optional sound feedback must never interrupt a form action.
  }
}
