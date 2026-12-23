// Shown across the dashboard, catalog and quotations. The "everly-*" storage keys
// below are internal and stay as they are: renaming them would orphan saved data.
export const business = { name: "Heaven Flowers", phone: "9929333786", phoneLink: "tel:+919929333786" }

export type Section = "Overview" | "Requests" | "Products" | "Categories" | "Quotations"
export type Request = { id: string; name: string; event: string; date: string; items: number; received: string; status: string; initials: string; color: string }
export type CustomerSubmission = Request & { phone: string; email: string; venue: string; notes: string; eventType: string; submittedAt: string; selectedProducts: { sku: string; name: string; quantity: number; category: string }[] }

export const persistedKeys = ["everly-products", "everly-categories", "everly-customer-requests", "everly-quotations"]
export function saveState(key: string, value: string) {
  localStorage.setItem(key, value)
  void fetch(`/api/state/${encodeURIComponent(key)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value }) }).catch(() => {})
}

export function loadCustomerRequests(): CustomerSubmission[] {
  try { return JSON.parse(localStorage.getItem("everly-customer-requests") || "[]") as CustomerSubmission[] } catch { return [] }
}

export const initialRequests: Request[] = [
  { id: "EV-2025-084", name: "Aarav Mehta", event: "Wedding celebration", date: "18 Dec, 2025", items: 12, received: "2 hours ago", status: "New request", initials: "AM", color: "sand" },
  { id: "EV-2025-083", name: "Priya Sharma", event: "Engagement ceremony", date: "22 Dec, 2025", items: 8, received: "Yesterday", status: "Under review", initials: "PS", color: "rose" },
  { id: "EV-2025-082", name: "Nisha Kapoor", event: "Wedding reception", date: "04 Jan, 2026", items: 16, received: "Yesterday", status: "Quotation sent", initials: "NK", color: "sage" },
  { id: "EV-2025-081", name: "Rohan & Mira", event: "Intimate wedding", date: "11 Jan, 2026", items: 6, received: "Dec 12, 2025", status: "Accepted", initials: "RM", color: "lilac" },
  { id: "EV-2025-080", name: "Ishita Verma", event: "Mehendi brunch", date: "15 Jan, 2026", items: 9, received: "Dec 11, 2025", status: "New request", initials: "IV", color: "peach" },
]

export const seedProducts = [
  { name: "The Garden Reverie", category: "Wedding Stage", sku: "WS-014", price: "₹1,85,000", image: "photo-1519741497674-611481863552", state: "Active" },
  { name: "Blush & Bloom Arch", category: "Flower Decoration", sku: "FL-028", price: "Request a quote", image: "photo-1490750967868-88aa4486c946", state: "Active" },
  { name: "Ivory Mandap Classic", category: "Mandap Decoration", sku: "MD-006", price: "₹2,40,000", image: "photo-1519225421980-715cb0215aed", state: "Active" },
  { name: "The Rosewood Table", category: "Table Decoration", sku: "TB-019", price: "₹18,500", image: "photo-1519167758481-83f550bb49b3", state: "Active" },
  { name: "Petal Pathway", category: "Entrance Decoration", sku: "EN-011", price: "Request a quote", image: "photo-1464366400600-7168b8af9bc3", state: "Active" },
  { name: "Golden Hour Lights", category: "Lighting & Props", sku: "LP-031", price: "₹32,000", image: "photo-1516450360452-9312f5e86fc7", state: "Inactive" },
]

export const seedCategories = [
  { name: "Wedding Decoration", count: 24, color: "#f3e7e3", icon: "✳" },
  { name: "Flower Decoration", count: 18, color: "#e7eee5", icon: "❋" },
  { name: "Wedding Stage", count: 12, color: "#f2eddf", icon: "⌂" },
  { name: "Mandap Decoration", count: 9, color: "#eee8e2", icon: "❀" },
  { name: "Entrance Decoration", count: 14, color: "#f5eae9", icon: "✺" },
  { name: "Table Decoration", count: 16, color: "#e9edf0", icon: "✣" },
  { name: "Lighting & Props", count: 11, color: "#f4eddf", icon: "✧" },
  { name: "Corporate Events", count: 7, color: "#e8ebee", icon: "▧" },
]

export type CatalogProduct = { name: string; category: string; sku: string; price: string; image: string; state: string; description?: string; createdAt?: string }
export type CatalogCategory = { name: string; count: number; color: string; icon: string }

export function loadProducts(): CatalogProduct[] { try { return JSON.parse(localStorage.getItem("everly-products") || "null") || seedProducts } catch { return seedProducts } }
export function loadCategories(): CatalogCategory[] { try { return JSON.parse(localStorage.getItem("everly-categories") || "null") || seedCategories } catch { return seedCategories } }

// Quotations are stored exactly as the quotation builder writes them.
export type Quote = {
  id: string; requestId: string; customer: string; event: string
  items: { sku: string; name: string; category: string; quantity: number; unitPrice: number }[]
  charge: number; discount: number; tax: number; total: number
  status: string; token: string
}
export function loadQuotes(): Quote[] {
  try { return JSON.parse(localStorage.getItem("everly-quotations") || "[]") as Quote[] } catch { return [] }
}

export const money = (value: number) => `₹${value.toLocaleString("en-IN")}`
export const photo = (id: string, width: number) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${width}&q=80`
