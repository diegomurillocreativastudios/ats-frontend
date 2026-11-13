/**
 * Navigates the window that opened this tab to `href`, then closes this tab.
 * Falls back to `navigate(href)` when there is no opener, assign fails, or close is blocked.
 */
export function returnToOpener(
  href: string,
  navigate: (href: string) => void,
): void {
  const opener = window.opener as Window | null
  if (opener && !opener.closed) {
    try {
      opener.location.assign(href)
      window.close()
      if (window.closed) return
    } catch {
      // opener not accessible: stay on this tab
    }
  }
  navigate(href)
}

/** True when the click should use the default link behavior (modifier / non-primary). */
export function isModifiedOrNonPrimaryClick(
  event: Pick<
    MouseEvent,
    "metaKey" | "ctrlKey" | "shiftKey" | "altKey" | "button"
  >,
): boolean {
  return (
    event.metaKey ||
    event.ctrlKey ||
    event.shiftKey ||
    event.altKey ||
    event.button !== 0
  )
}
