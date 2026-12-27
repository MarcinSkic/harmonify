<script setup lang="ts">
import { Upload } from '@lucide/vue'
import { ref } from 'vue'
import { toast } from 'vue-sonner'
import { Button } from '@/components/ui/button'
import { parseContestsJSON } from '@/lib/contestJson'
import { ContestService } from '@/services'

const jsonInput = ref<HTMLInputElement | null>(null)

async function onFileSelected(event: Event) {
  const file = (event.target as HTMLInputElement).files?.[0]
  if (!file)
    return

  try {
    const text = await file.text()
    const { rows, errors } = parseContestsJSON(text)
    const { created, updated } = await ContestService.importContests(rows)

    if (rows.length > 0 || errors.length === 0) {
      toast.success(`Imported ${created + updated} ${created + updated === 1
        ? 'contest'
        : 'contests'} (${created} created, ${updated} replaced)`)
    }

    if (errors.length > 0) {
      toast.warning(
        `Skipped ${errors.length} ${errors.length === 1
          ? 'entry'
          : 'entries'}: ${errors.slice(0, 3).map(e => `#${e.index}: ${e.message}`).join(', ')}${errors.length > 3
          ? '…'
          : ''}`,
      )
    }
  }
  catch (e) {
    toast.error(e instanceof Error
      ? e.message
      : 'JSON import failed')
  }
  finally {
    if (jsonInput.value)
      jsonInput.value.value = ''
  }
}
</script>

<template>
  <input
    ref="jsonInput"
    type="file"
    accept=".json,application/json"
    class="hidden"
    @change="onFileSelected"
  >
  <Button variant="outline" @click="jsonInput?.click()">
    <Upload />
    <span
      class="
        sr-only
        sm:not-sr-only
      "
    >Import</span>
  </Button>
</template>
