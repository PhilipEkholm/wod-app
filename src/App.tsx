import { useCallback, useEffect, useState } from 'react'
import { createDemoStore } from './demo.ts'
import {
  createGoogleStore,
  isConfigured,
  loadGoogle,
  pickSpreadsheet,
  signIn,
  SignInRequiredError,
} from './google.ts'
import { draftKey, useDrafts } from './useDrafts.ts'
import {
  findExercise,
  MissingExerciseError,
  type Exercise,
  type Store,
  type Workout,
  type WorkoutSummary,
} from './workout.ts'

const SPREADSHEET_KEY = 'spreadsheetId'
const QUICK_RESULTS = ['Check', 'Lätt', 'Tungt', 'DNF']

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : 'Något gick fel.')

function useHashTab(): string {
  const read = () => decodeURIComponent(location.hash.slice(1))
  const [tab, setTab] = useState(read)
  useEffect(() => {
    const onChange = () => setTab(read())
    window.addEventListener('hashchange', onChange)
    return () => window.removeEventListener('hashchange', onChange)
  }, [])
  return tab
}

export function App() {
  const [store, setStore] = useState<Store>()
  const [signedIn, setSignedIn] = useState(false)
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<unknown>()

  useEffect(() => {
    if (isConfigured) loadGoogle().then(() => setReady(true), setError)
  }, [])

  async function choose() {
    try {
      const id = await pickSpreadsheet()
      if (!id) return
      localStorage.setItem(SPREADSHEET_KEY, id)
      location.hash = ''
      setStore(createGoogleStore(id))
    } catch (cause) {
      if (cause instanceof SignInRequiredError) {
        setStore(undefined)
        setSignedIn(false)
      }
      setError(cause)
    }
  }

  async function login() {
    setError(undefined)
    try {
      await signIn()
      setSignedIn(true)
      const id = localStorage.getItem(SPREADSHEET_KEY)
      if (id) setStore(createGoogleStore(id))
    } catch (cause) {
      setError(cause)
    }
  }

  if (store) {
    return <Workouts key={store.id} store={store} onSwitch={store.id === 'demo' ? undefined : choose} />
  }

  return (
    <main className="welcome">
      <h1>WOD</h1>
      <p>Läs dagens pass från ditt kalkylark och fyll i resultatet medan du tränar.</p>
      {!isConfigured && <p className="notice">Google-inloggningen är inte konfigurerad. Se .env.example.</p>}
      {error !== undefined && (
        <p className="notice" role="alert">
          {errorMessage(error)}
        </p>
      )}
      {isConfigured && !signedIn && (
        <button className="primary" disabled={!ready} onClick={login}>
          Logga in med Google
        </button>
      )}
      {signedIn && (
        <button className="primary" onClick={choose}>
          Välj kalkylark
        </button>
      )}
      {import.meta.env.DEV && <button onClick={() => setStore(createDemoStore())}>Prova med exempelpass</button>}
    </main>
  )
}

function Workouts({ store, onSwitch }: { store: Store; onSwitch?: () => void }) {
  const tab = useHashTab()
  const sync = useDrafts(store)

  return (
    <>
      <SyncNotice sync={sync} />
      {tab ? (
        <WorkoutView key={tab} store={store} tab={tab} sync={sync} />
      ) : (
        <WorkoutList store={store} onSwitch={onSwitch} />
      )}
    </>
  )
}

type Sync = ReturnType<typeof useDrafts>

function SyncNotice({ sync }: { sync: Sync }) {
  if (sync.error === undefined) return null
  if (sync.error instanceof MissingExerciseError) {
    return (
      <div className="notice sticky" role="alert">
        <span>Övningen "{sync.error.message}" finns inte längre i arket, så resultatet kan inte sparas.</span>
        <button onClick={sync.discardMissing}>Kasta resultatet</button>
      </div>
    )
  }
  return <ErrorNotice error={sync.error} detail="Resultaten ligger kvar på enheten." onRetry={sync.flush} />
}

function ErrorNotice({ error, detail, onRetry }: { error: unknown; detail?: string; onRetry: () => void }) {
  const expired = error instanceof SignInRequiredError

  async function retry() {
    if (expired) {
      try {
        await signIn()
      } catch {
        return
      }
    }
    onRetry()
  }

  return (
    <div className="notice sticky" role="alert">
      <span>
        {errorMessage(error)} {detail}
      </span>
      <button onClick={retry}>{expired ? 'Logga in igen' : 'Försök igen'}</button>
    </div>
  )
}

function useLoad<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>()
  const [error, setError] = useState<unknown>()
  const reload = useCallback(() => {
    setError(undefined)
    load().then(setData, setError)
  }, [load])
  useEffect(reload, [reload])
  return { data, error, reload }
}

function WorkoutList({ store, onSwitch }: { store: Store; onSwitch?: () => void }) {
  const { data, error, reload } = useLoad<WorkoutSummary[]>(store.listWorkouts)

  return (
    <main>
      <header>
        <h1>Pass</h1>
        {onSwitch && <button onClick={onSwitch}>Byt kalkylark</button>}
      </header>
      {error !== undefined && <ErrorNotice error={error} onRetry={reload} />}
      {!data && error === undefined && <p>Laddar…</p>}
      <ul className="grid">
        {data?.map((workout) => (
          <li key={workout.tab}>
            <a className="card" href={`#${encodeURIComponent(workout.tab)}`}>
              <strong>{workout.title}</strong>
              <span className="muted">{workout.note || workout.tab}</span>
            </a>
          </li>
        ))}
      </ul>
    </main>
  )
}

function WorkoutView({ store, tab, sync }: { store: Store; tab: string; sync: Sync }) {
  const [initialDrafts] = useState(() => Object.values(sync.drafts).filter((draft) => draft.tab === tab))
  const [edits, setEdits] = useState<Record<number, string>>({})
  const load = useCallback(async () => {
    const workout = await store.loadWorkout(tab)
    for (const draft of initialDrafts) {
      const exercise = findExercise(workout, draft)
      if (exercise) exercise.result = draft.result
    }
    return workout
  }, [store, tab, initialDrafts])
  const { data: workout, error, reload } = useLoad<Workout>(load)

  if (!workout) {
    return (
      <main>
        <a href="#">‹ Alla pass</a>
        {error === undefined ? <p>Laddar…</p> : <ErrorNotice error={error} onRetry={reload} />}
      </main>
    )
  }

  const resultOf = (exercise: Exercise) => edits[exercise.row] ?? exercise.result
  const sections = Map.groupBy(workout.exercises, (exercise) => exercise.section)
  const done = workout.exercises.filter((exercise) => resultOf(exercise).trim()).length

  return (
    <main>
      <a href="#">‹ Alla pass</a>
      <h1>{workout.title || tab}</h1>
      <p className="muted">{workout.note}</p>
      <label className="progress">
        {done} av {workout.exercises.length} ifyllda
        <progress value={done} max={workout.exercises.length} />
      </label>
      {[...sections].map(([section, exercises]) => (
        <section key={section}>
          <h2>{section}</h2>
          <div className="grid">
            {exercises.map((exercise) => {
              const { row, name } = exercise
              const target = { tab, row, section, name }
              return (
                <ExerciseCard
                  key={row}
                  exercise={exercise}
                  result={resultOf(exercise)}
                  pending={draftKey(target) in sync.drafts}
                  onChange={(result) => {
                    setEdits((current) => ({ ...current, [row]: result }))
                    sync.setResult({ ...target, result })
                  }}
                />
              )
            })}
          </div>
        </section>
      ))}
    </main>
  )
}

interface ExerciseCardProps {
  exercise: Exercise
  result: string
  pending: boolean
  onChange: (result: string) => void
}

function ExerciseCard({ exercise, result, pending, onChange }: ExerciseCardProps) {
  const id = `result-${exercise.row}`
  return (
    <article className={result.trim() ? 'card done' : 'card'}>
      <h3>
        {exercise.name}
        {exercise.minutes && <span className="muted">{exercise.minutes} min</span>}
      </h3>
      <p>{exercise.plan}</p>
      {exercise.cue && <p className="muted">{exercise.cue}</p>}
      {exercise.easier && (
        <details>
          <summary>Enklare variant</summary>
          {exercise.easier}
        </details>
      )}
      <div className="result">
        <label htmlFor={id}>Resultat</label>
        <span className="muted" role="status">
          {pending ? 'Sparar…' : result.trim() && 'Sparat'}
        </span>
      </div>
      <textarea id={id} rows={2} value={result} onChange={(event) => onChange(event.target.value)} />
      <div className="chips">
        {QUICK_RESULTS.map((text) => (
          <button key={text} onClick={() => onChange(result.trim() ? `${result.trimEnd()}, ${text.toLowerCase()}` : text)}>
            {text}
          </button>
        ))}
      </div>
    </article>
  )
}
