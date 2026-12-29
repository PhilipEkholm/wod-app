export interface Exercise {
  /** 1-based row number in the sheet. */
  row: number
  section: string
  minutes: string
  name: string
  plan: string
  cue: string
  easier: string
  result: string
}

export interface Workout {
  title: string
  note: string
  resultColumn: string
  exercises: Exercise[]
}

export interface WorkoutSummary {
  tab: string
  title: string
  note: string
}

export interface Draft {
  tab: string
  row: number
  section: string
  name: string
  result: string
}

export interface Store {
  id: string
  listWorkouts(): Promise<WorkoutSummary[]>
  loadWorkout(tab: string): Promise<Workout>
  saveResult(draft: Draft): Promise<void>
}

export class MissingExerciseError extends Error { }

export function parseWorkout(rows: string[][]): Workout {
  const cells = rows.map((row) => row.map((cell) => cell.trim()))
  const headerIndex = cells.findIndex((row) => row.includes('Övning') && row.includes('Resultat'))
  const header = cells[headerIndex]
  if (!header) {
    throw new Error('Fliken saknar en rubrikrad med kolumnerna "Övning" och "Resultat".')
  }

  const intro = cells.slice(0, headerIndex).map((row) => row[0] ?? '')
  const exercises = cells.slice(headerIndex + 1).flatMap((row, index) => {
    const cell = (column: string) => row[header.indexOf(column)] ?? ''
    const exercise: Exercise = {
      row: headerIndex + index + 2,
      section: cell('Del'),
      minutes: cell('Min'),
      name: cell('Övning'),
      plan: cell('Upplägg'),
      cue: cell('Tänk på'),
      easier: cell('Enklare variant'),
      result: cell('Resultat'),
    }
    return exercise.name ? [exercise] : []
  })

  return {
    title: intro[0] ?? '',
    note: intro.slice(1).filter(Boolean).join(' '),
    resultColumn: String.fromCharCode(65 + header.indexOf('Resultat')),
    exercises,
  }
}

/** Finds the exercise a draft belongs to, even if rows have moved in the sheet. */
export function findExercise(workout: Workout, draft: Draft): Exercise | undefined {
  const matches = workout.exercises.filter(
    (exercise) => exercise.name === draft.name && exercise.section === draft.section,
  )
  return matches.find((exercise) => exercise.row === draft.row) ?? matches[0]
}
