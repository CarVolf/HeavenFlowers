import type { DashboardData, ProductInput, QuoteInput } from "./data"

/** A 401 on a dashboard call means the session ended, so show the sign-in screen. */
async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(path, { method, credentials: "same-origin", ...(method === "GET" ? {} : { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) }) })
  } catch {
    throw new Error("Can’t reach the server. Nothing was saved. Please try again.")
  }
  if (response.status === 401) window.dispatchEvent(new Event("auth-expired"))
  const data = await response.json().catch(() => ({})) as T & { error?: string }
  if (!response.ok) throw new Error(data.error || "Something went wrong. Please try again.")
  return data
}

export const loadDashboard = () => call<DashboardData>("GET", "/api/dashboard")
export const addProduct = (product: ProductInput) => call("POST", "/api/products", product)
export const updateProduct = (id: number, product: ProductInput) => call("PUT", `/api/products/${id}`, product)
export const deleteProduct = (id: number) => call("DELETE", `/api/products/${id}`)
export const addCategory = (name: string) => call("POST", "/api/categories", { name })
export const deleteCategory = (id: number) => call("DELETE", `/api/categories/${id}`)
export const setRequestStatus = (id: string, status: string) => call("POST", `/api/requests/${encodeURIComponent(id)}/status`, { status })
export const saveQuotation = (quote: QuoteInput) => call("POST", "/api/quotations", quote)
export const submitEnquiry = (enquiry: object) => call<{ id: string }>("POST", "/api/requests", enquiry)
