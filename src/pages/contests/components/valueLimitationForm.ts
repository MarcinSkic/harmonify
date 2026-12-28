// Pure helpers for `ValueLimitationEditDialog.vue`: the mapping between a stored `FieldLimitation` and
// the form that edits it, in both directions.

import type { FieldLimitation, MultiValueMode, OtherValueException } from '@/engine'

export interface PairRow {
  name: string
  limit: number | null
  multiValue: MultiValueMode
  /** Carried through untouched — this dialog has no UI for editing a pair's own exceptions. */
  exceptions?: OtherValueException[]
}

export interface LimitationForm {
  name: string
  selfLimit: number | null
  multiValue: MultiValueMode
  pairs: PairRow[]
  /** Carried through untouched — the dialog copies input to local state, it never edits it live. */
  exceptions: FieldLimitation['exceptions']
}

/** A blank form for `null`, a new entry. */
export function formFromLimitation(limitation: FieldLimitation | null): LimitationForm {
  return {
    name: limitation?.name ?? '',
    selfLimit: limitation?.selfLimit ?? null,
    multiValue: limitation?.multiValue ?? 'all',
    pairs: (limitation?.otherValuesLimit ?? []).map(pair => ({
      name: pair.name,
      limit: pair.limit,
      multiValue: pair.multiValue ?? 'all',
      exceptions: pair.exceptions,
    })),
    exceptions: limitation?.exceptions,
  }
}

/** The entry as the form has it, still to be checked with `fieldLimitationSchema`. */
export function limitationFromForm(form: LimitationForm): FieldLimitation {
  // A freshly added, still-blank row is a no-op, not a mistake — drop it instead of handing the
  // schema a `{ name: '', limit: NaN }` that reports an error the user has no way to connect to it.
  const filledPairs = form.pairs.filter(pair => pair.name.trim() !== '' || pair.limit !== null)

  return {
    name: form.name.trim(),
    selfLimit: form.selfLimit ?? undefined,
    multiValue: form.multiValue !== 'all'
      ? form.multiValue
      : undefined,
    otherValuesLimit: filledPairs.length > 0
      ? filledPairs.map(pair => ({
          name: pair.name.trim(),
          limit: pair.limit ?? Number.NaN,
          multiValue: pair.multiValue !== 'all'
            ? pair.multiValue
            : undefined,
          exceptions: pair.exceptions,
        }))
      : undefined,
    exceptions: form.exceptions,
  }
}
