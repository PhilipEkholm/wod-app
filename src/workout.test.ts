import assert from 'node:assert/strict'
import { test } from 'node:test'
import { sampleRows } from './demo.ts'
import { findExercise, parseWorkout } from './workout.ts'

test('parses title, note and exercises, and skips the total row', () => {
  const workout = parseWorkout(sampleRows)
  assert.equal(workout.title, 'Teknikpass: double unders, styrka och toes-to-bar')
  assert.match(workout.note, /^Lördag 19 december 2026/)
  assert.equal(workout.resultColumn, 'G')
  assert.equal(workout.exercises.length, 12)
  assert.equal(workout.exercises[0]?.row, 4)
  assert.equal(workout.exercises[5]?.name, 'Frontböj')
  assert.equal(workout.exercises[5]?.row, 9)
})

test('follows the header when columns are reordered', () => {
  const workout = parseWorkout([
    ['Resultat', 'Övning'],
    ['3x5', 'Frontböj'],
  ])
  assert.equal(workout.resultColumn, 'A')
  assert.equal(workout.exercises[0]?.result, '3x5')
})

test('rejects a tab without a header row', () => {
  assert.throws(() => parseWorkout([['Anteckningar']]), /rubrikrad/)
})

test('finds an exercise whose row has moved', () => {
  const moved = parseWorkout([['Extra rad'], ...sampleRows])
  const draft = { tab: 'Blad1', row: 9, section: 'Styrka', name: 'Frontböj', result: '' }
  assert.equal(findExercise(moved, draft)?.row, 10)
  assert.equal(findExercise(moved, { ...draft, name: 'Marklyft' }), undefined)
})
