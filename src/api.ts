import { persistedKeys, type NewQuote } from "./data"

const PENDING_KEY = "hf-pending-sync"
const REQUESTS_KEY = "everly-customer-requests"
const QUOTATIONS_KEY = "everly-quotations"
const json = { "Content-Type": "application/json" }

/** Fetch for signed-in dashboard calls: a 401 means the session ended, so show the sign-in screen. */
async function apiFetch(input: string, init?: RequestInit) {
  const response = await fetch(input, { credentials: "same-origin", ...init })
  if (response.status === 401) window.dispatchEvent(new Event("auth-expired"))
  return response
}

function pendingKeys(): string[] {
  try { return JSON.parse(localStorage.getItem(PENDING_KEY) || "[]") as string[] } catch { return [] }
}
function markPending(key: string, pending: boolean) {
  const next = new Set(pendingKeys())
  if (pending) next.add(key); else next.delete(key)
  localStorage.setItem(PENDING_KEY, JSON.stringify([...next]))
}

async function putList(key: string, value: string) {
  return apiFetch(`/api/state/${encodeURIComponent(key)}`, { method: "PUT", headers: json, body: JSON.stringify({ value }) })
}

/** Saves a list only the studio edits (products, categories). */
export function saveState(key: "everly-products" | "everly-categories", value: string) {
  localStorage.setItem(key, value)
  // Remember unsaved edits (offline or signed out) so the next sync pushes them instead of overwriting them.
  markPending(key, true)
  void putList(key, value).then(response => { if (response.ok) markPending(key, false) }).catch(() => {})
}

async function pull(key: string) {
  if (pendingKeys().includes(key)) return
  const response = await apiFetch(`/api/state/${encodeURIComponent(key)}`)
  if (!response.ok) return
  const { value } = await response.json() as { value: string | null }
  const local = localStorage.getItem(key)
  if (value !== null) localStorage.setItem(key, value)
  else if (local !== null) await putList(key, local) // first run: import what this browser already has
}

/** Pushes unsaved edits, then loads everything the dashboard shows. */
export async function syncAll() {
  for (const key of persistedKeys) {
    const local = localStorage.getItem(key)
    if (pendingKeys().includes(key) && local !== null) {
      if ((await putList(key, local)).ok) markPending(key, false)
    } else await pull(key)
  }
}

/** Customers send enquiries and answer quotations from their own devices, so these are re-read often. */
export async function refreshCustomerActivity() {
  await Promise.all([pull(REQUESTS_KEY), pull(QUOTATIONS_KEY)])
}

async function post<T>(path: string, body: unknown): Promise<T> {
  const response = await apiFetch(path, { method: "POST", headers: json, body: JSON.stringify(body) })
  const data = await response.json().catch(() => ({})) as T & { error?: string }
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.")
  return data
}

export const setRequestStatus = (id: string, status: string) => post(`/api/requests/${encodeURIComponent(id)}/status`, { status })
export const saveQuotation = (quote: NewQuote) => post("/api/quotations", quote)
export const submitEnquiry = (enquiry: object) => post<{ id: string }>("/api/requests", enquiry)

export function clearDashboardCache() {
  for (const key of [...persistedKeys, PENDING_KEY]) localStorage.removeItem(key)
}
