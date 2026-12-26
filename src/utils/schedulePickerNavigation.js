// Match the create-event header's desktop layout, checking again after a resize.
export function shouldAdvanceSchedulePicker() {
  return (
    typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1025px)').matches === true
  )
}
