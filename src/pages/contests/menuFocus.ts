/**
 * Focuses the "⋮" button of a category tile or a contest card, found by the id it is marked with.
 * A dialog opened from a menu cannot return the focus by itself: the item that opened it is gone.
 */
export function focusMenuOf(root: ParentNode | null, marker: 'data-category-id' | 'data-contest-id', id: string): boolean {
  const button = root?.querySelector<HTMLElement>(`[${marker}="${id}"] [aria-haspopup="menu"]`)
  button?.focus()
  return button != null
}

/** Focuses the button of a category tile that opens its editor. */
export function focusTile(root: ParentNode | null, categoryId: string) {
  root?.querySelector<HTMLElement>(`[data-category-id="${categoryId}"] > button`)?.focus()
}

/** The item that takes the place of a removed one: the next, else the previous. */
export function neighbourOf<T extends { id: string }>(items: T[], id: string): T | undefined {
  const index = items.findIndex(item => item.id === id)
  return items[index + 1] ?? items[index - 1]
}
