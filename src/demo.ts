import { findExercise, MissingExerciseError, parseWorkout, type Store } from './workout.ts'

export const sampleRows: string[][] = [
  ['Teknikpass: double unders, styrka och toes-to-bar'],
  ['Lördag 19 december 2026. Avsluta varje set medan tekniken fortfarande är bra.'],
  ['Del', 'Min', 'Övning', 'Upplägg', 'Tänk på', 'Enklare variant', 'Resultat'],
  ['Uppvärmning', '4', 'Rodd eller cykel', 'Lugnt tempo, öka lite sista minuten', 'Bli varm utan att bli trött', 'Rask gång på löpband'],
  ['Uppvärmning', '4', 'Axlar, bål och vader', '2 varv: 10 scap pull-ups, 10 hollow rocks, 10 tåhävningar', 'Raka armar i scap pull-ups, bara skulderbladen rör sig', 'Hollow hold 20 s istället för rocks'],
  ['Double unders', '3', 'Singelhopp', '3 set x 30 hopp, vila 20 s', 'Höga, lugna hopp med händerna vid höfterna', 'Hoppa utan rep och klappa på låren i takten'],
  ['Double unders', '4', 'Singel, singel, dubbel', '5 set x 5 varv (2 singlar + 1 dubbel), vila 20 s', 'Samma hopphöjd hela tiden, snärten kommer från handlederna', '3 singlar + 1 dubbel'],
  ['Double unders', '7', 'Double unders på tid', 'EMOM 7 min: 20 s hopp, 40 s vila. Anteckna bästa serien', 'Rak kropp, blicken fram, sparka inte bak hälarna', 'Fortsätt med singel, singel, dubbel'],
  ['Styrka', '7', 'Frontböj', '2 lätta uppvärmningsset, sen 3 set x 5 på ca 50 kg, vila 60 s', 'Höga armbågar, bröstet upp, hela foten i golvet', 'Goblet squat med kettlebell'],
  ['Styrka', '5', 'Axelpress', '3 set x 5 på ca 35 kg, vila 60 s', 'Spänn mage och rumpa, håll stången nära ansiktet', 'Hantelpress'],
  ['Toes-to-bar', '3', 'Kipsving', '3 set x 8, vila 30 s', 'Växla mellan hollow och arch, rörelsen startar i axlarna', 'Mindre sving, eller hollow och arch på golvet'],
  ['Toes-to-bar', '4', 'Knälyft med kip', '3 set x 6, vila 45 s', 'Tryck ner stången med raka armar när knäna går upp', 'Hängande knälyft utan sving'],
  ['Toes-to-bar', '6', 'Toes-to-bar i små set', '5 set x 3-5 reps, vila 45 s', 'Dra ner fötterna aktivt så att du behåller rytmen', 'Fötterna så högt du når med bra rytm'],
  ['Kombo', '6', 'Allt ihop i lugnt tempo', '3 varv, ny station varje minut: 20 s double unders / 3-5 toes-to-bar', 'Jämn rytm, ingen tävling. Hoppa över om greppet är slut', 'Singelhopp / 5 knälyft'],
  ['Nedvarvning', '4', 'Häng och stretch', '30 s häng, 45 s latsstretch per sida, 45 s vadstretch per sida', 'Andas lugnt', 'Skippa hänget om händerna är slitna'],
  ['Totalt', '57', '', 'Resten av timmen går till byten mellan momenten'],
]

export function createDemoStore(): Store {
  const workout = parseWorkout(sampleRows)
  return {
    id: 'demo',
    listWorkouts: async () => [{ tab: 'Blad1', title: workout.title, note: workout.note }],
    loadWorkout: async () => structuredClone(workout),
    saveResult: async (draft) => {
      const exercise = findExercise(workout, draft)
      if (!exercise) throw new MissingExerciseError(draft.name)
      exercise.result = draft.result
    },
  }
}
