/** Which tab may write the save, and whether its decor button shows. Pure: the app feeds events in. */
export interface Owner {
  saving: boolean
  decor: boolean
  /** Read-only: another tab saved while this one was hidden; follow it once when shown. */
  behind?: boolean
}
export type OwnerEvent = 'hidden' | 'visible' | 'external'
export type OwnerDo = 'save' | 'reload' | 'reward'

/**
 * One step of the tab-owner rule. `hidden` is the tab's current visibility (an `external` event
 * means another tab wrote the save). A read-only village never saves; it follows `external` at
 * once when shown, and while hidden waits to reload once on `visible`.
 */
export function ownerStep(
  o: Owner,
  ev: OwnerEvent,
  kind: 'saved' | 'readonly',
  hidden: boolean,
): { owner: Owner; do: OwnerDo[] } {
  if (kind === 'readonly') {
    if (ev === 'external')
      return hidden ? { owner: { ...o, behind: true }, do: [] } : { owner: o, do: ['reload'] }
    if (ev === 'visible' && o.behind) return { owner: { ...o, behind: false }, do: ['reload'] }
    return { owner: o, do: [] }
  }
  if (ev === 'hidden')
    return o.saving ? { owner: { ...o, saving: false }, do: ['save'] } : { owner: o, do: [] }
  if (ev === 'visible') return { owner: { saving: true, decor: true }, do: ['reload', 'reward'] }
  return hidden ? { owner: o, do: [] } : { owner: { saving: false, decor: false }, do: [] }
}
