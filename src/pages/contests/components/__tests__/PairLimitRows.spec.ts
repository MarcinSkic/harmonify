import type { PairRow } from '../valueLimitationForm'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, ref } from 'vue'
import PairLimitRows from '../PairLimitRows.vue'

describe('pairLimitRows', () => {
  it('writes an edit, an added row and a removed one back to the form', async () => {
    const pairs = ref<PairRow[]>([
      { name: 'album', limit: 2, multiValue: 'all' },
    ])
    const wrapper = mount(defineComponent({
      setup: () => () => h('div', [
        h(PairLimitRows, {
          'modelValue': pairs.value,
          'onUpdate:modelValue': (rows: PairRow[]) => (pairs.value = rows),
          'fieldSuggestions': [],
        }),
      ]),
    }))
    const button = (index: number) => wrapper.findAll('button').at(index)!

    await wrapper.find('input[placeholder="Field"]').setValue('artist')
    expect(pairs.value[0].name).toBe('artist')

    await button(-1).trigger('click')
    expect(pairs.value).toEqual([
      { name: 'artist', limit: 2, multiValue: 'all' },
      { name: '', limit: null, multiValue: 'all' },
    ])

    await nextTick()
    // The last button of the first row removes it.
    await wrapper.findAll('button.size-9')[0].trigger('click')
    expect(pairs.value).toEqual([
      { name: '', limit: null, multiValue: 'all' },
    ])
  })
})
