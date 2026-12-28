import type { FieldLimitation } from '@/engine'
import { describe, expect, it } from 'vitest'
import { fieldLimitationSchema } from '@/engine'
import { formFromLimitation, limitationFromForm } from '../valueLimitationForm'

describe('valueLimitationForm', () => {
  it('gives an entry back as it was, exceptions included', () => {
    const limitation: FieldLimitation = {
      name: 'work',
      selfLimit: 3,
      multiValue: 'first',
      otherValuesLimit: [
        {
          name: 'album',
          limit: 2,
          multiValue: 'first',
          exceptions: [
            { value: 'OST', limit: 4 },
          ],
        },
      ],
      exceptions: [
        { value: 'Madoka', selfLimit: 5 },
      ],
    }

    expect(limitationFromForm(formFromLimitation(limitation))).toEqual(limitation)
  })

  it('leaves out what a blank form and the default mode do not say', () => {
    const form = formFromLimitation(null)
    form.name = ' work '
    form.pairs = [
      { name: ' ', limit: null, multiValue: 'first' },
    ]

    expect(limitationFromForm(form)).toEqual({ name: 'work' })
  })

  it('keeps a half-filled pair for the schema to refuse', () => {
    const form = formFromLimitation({ name: 'work', selfLimit: 1 })
    form.pairs = [
      { name: 'album', limit: null, multiValue: 'all' },
    ]

    expect(fieldLimitationSchema.safeParse(limitationFromForm(form)).success).toBe(false)
  })
})
