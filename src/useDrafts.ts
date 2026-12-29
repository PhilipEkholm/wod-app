import { useCallback, useEffect, useRef, useState } from 'react'
import { MissingExerciseError, type Draft, type Store } from './workout.ts'

type Drafts = Record<string, Draft>

export const draftKey = (draft: Omit<Draft, 'result'>) =>
  JSON.stringify([draft.tab, draft.section, draft.name, draft.row])

/** Keeps unsaved results in localStorage until they have been written to the store. */
export function useDrafts(store: Store) {
  const storageKey = `drafts:${store.id}`
  const [drafts, setDrafts] = useState<Drafts>(() => JSON.parse(localStorage.getItem(storageKey) ?? '{}'))
  const [error, setError] = useState<unknown>()
  const latest = useRef(drafts)
  const flushing = useRef(false)

  const update = useCallback(
    (next: Drafts) => {
      latest.current = next
      localStorage.setItem(storageKey, JSON.stringify(next))
      setDrafts(next)
    },
    [storageKey],
  )

  const discard = useCallback(
    (key: string) => {
      const { [key]: _removed, ...rest } = latest.current
      update(rest)
    },
    [update],
  )

  const flush = useCallback(async () => {
    if (flushing.current) return
    flushing.current = true
    const missing = new Set<string>()
    let failure: unknown
    for (; ;) {
      const entry = Object.entries(latest.current).find(([key]) => !missing.has(key))
      if (!entry) break
      const [key, draft] = entry
      try {
        await store.saveResult(draft)
        if (latest.current[key]?.result === draft.result) discard(key)
      } catch (cause) {
        failure = cause
        if (!(cause instanceof MissingExerciseError)) break
        missing.add(key)
      }
    }
    flushing.current = false
    setError(failure)
  }, [store, discard])

  useEffect(() => {
    if (Object.keys(drafts).length === 0) return
    const timer = setTimeout(flush, 800)
    return () => clearTimeout(timer)
  }, [drafts, flush])

  useEffect(() => {
    window.addEventListener('online', flush)
    return () => window.removeEventListener('online', flush)
  }, [flush])

  const setResult = (draft: Draft) => update({ ...latest.current, [draftKey(draft)]: draft })

  const discardMissing = () => {
    if (error instanceof MissingExerciseError) {
      for (const [key, draft] of Object.entries(latest.current)) {
        if (draft.name === error.message) discard(key)
      }
      setError(undefined)
    }
  }

  return { drafts, error, setResult, flush, discardMissing }
}
