import { findExercise, MissingExerciseError, parseWorkout, type Store } from './workout.ts'

const clientId: string = import.meta.env.VITE_GOOGLE_CLIENT_ID ?? ''
const apiKey: string = import.meta.env.VITE_GOOGLE_API_KEY ?? ''
const appId: string = import.meta.env.VITE_GOOGLE_APP_ID ?? ''

export const isConfigured = Boolean(clientId && apiKey && appId)

export class SignInRequiredError extends Error {
  constructor() {
    super('Inloggningen har gått ut.')
  }
}

let accessToken: string | undefined

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Kunde inte ladda Google-inloggningen. Är du online?'))
    document.head.append(script)
  })
}

// Loaded before the sign-in tap, since browsers block popups opened after a delay.
export async function loadGoogle(): Promise<void> {
  await Promise.all([
    loadScript('https://accounts.google.com/gsi/client'),
    loadScript('https://apis.google.com/js/api.js').then(
      () => new Promise<void>((resolve) => gapi.load('picker', () => resolve())),
    ),
  ])
}

export function signIn(): Promise<void> {
  return new Promise((resolve, reject) => {
    google.accounts.oauth2
      .initTokenClient({
        client_id: clientId,
        // Only gives access to files the user has selected in the picker.
        scope: 'https://www.googleapis.com/auth/drive.file',
        prompt: '',
        callback: (response) => {
          if (!response.access_token) {
            reject(new Error('Inloggningen misslyckades.'))
            return
          }
          accessToken = response.access_token
          resolve()
        },
        error_callback: () => reject(new Error('Inloggningen avbröts.')),
      })
      .requestAccessToken()
  })
}

export function pickSpreadsheet(): Promise<string | undefined> {
  return new Promise((resolve, reject) => {
    if (!accessToken) {
      reject(new SignInRequiredError())
      return
    }
    const view = new google.picker.DocsView(google.picker.ViewId.SPREADSHEETS)
    view.setMode(google.picker.DocsViewMode.LIST)
    new google.picker.PickerBuilder()
      .addView(view)
      .setOAuthToken(accessToken)
      .setDeveloperKey(apiKey)
      .setAppId(appId)
      .setLocale('sv')
      .setCallback((data) => {
        if (data.action === google.picker.Action.PICKED) resolve(data.docs?.[0]?.id)
        if (data.action === google.picker.Action.CANCEL) resolve(undefined)
      })
      .build()
      .setVisible(true)
  })
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  if (!accessToken) throw new SignInRequiredError()
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${url}`, {
    ...init,
    headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
  })
  if (response.status === 401) {
    accessToken = undefined
    throw new SignInRequiredError()
  }
  if (response.status === 403 || response.status === 404) {
    throw new Error('Appen kommer inte åt kalkylarket. Välj det igen med "Byt kalkylark".')
  }
  if (!response.ok) throw new Error(`Google Sheets svarade med fel ${response.status}.`)
  return response.json() as Promise<T>
}

const range = (tab: string, cells: string) => encodeURIComponent(`'${tab.replaceAll("'", "''")}'!${cells}`)

export function createGoogleStore(spreadsheetId: string): Store {
  const base = encodeURIComponent(spreadsheetId)

  async function loadWorkout(tab: string) {
    const { values } = await request<{ values?: string[][] }>(`${base}/values/${range(tab, 'A:Z')}`)
    return parseWorkout(values ?? [])
  }

  return {
    id: spreadsheetId,
    loadWorkout,

    async listWorkouts() {
      const { sheets } = await request<{ sheets: { properties: { title: string } }[] }>(
        `${base}?fields=sheets.properties.title`,
      )
      const tabs = sheets.map((sheet) => sheet.properties.title)
      const query = tabs.map((tab) => `ranges=${range(tab, 'A1:A2')}`).join('&')
      const { valueRanges } = await request<{ valueRanges: { values?: string[][] }[] }>(
        `${base}/values:batchGet?${query}`,
      )
      return tabs.map((tab, index) => {
        const values = valueRanges[index]?.values
        return { tab, title: values?.[0]?.[0] || tab, note: values?.[1]?.[0] ?? '' }
      })
    },

    async saveResult(draft) {
      const workout = await loadWorkout(draft.tab)
      const exercise = findExercise(workout, draft)
      if (!exercise) throw new MissingExerciseError(draft.name)
      // RAW keeps Sheets from turning "3-5" into a date or "=..." into a formula.
      await request(
        `${base}/values/${range(draft.tab, `${workout.resultColumn}${exercise.row}`)}?valueInputOption=RAW`,
        { method: 'PUT', body: JSON.stringify({ values: [[draft.result]] }) },
      )
    },
  }
}
