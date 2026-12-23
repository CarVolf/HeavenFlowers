// Shown across the dashboard, catalog and quotations.
export const business = { name: "Heaven Flowers", phone: "9929333786", phoneLink: "tel:+919929333786", whatsapp: "919929333786" }

export type Section = "Overview" | "Requests" | "Products" | "Categories" | "Quotations"

/** price is in rupees; null means "Ask price". */
export type Product = { id: number; name: string; description: string; price: number | null; sku: string; category: string; image: string; state: "Active" | "Inactive" }
/** image is a base64 JPEG, sent only when a new picture was chosen. */
export type ProductInput = Omit<Product, "id" | "image"> & { image?: string }
export type Category = { id: number; name: string; count: number }
export type RequestItem = { id: number; sku: string; name: string; category: string; quantity: number; catalogPrice: number | null }
export type Request = { id: string; name: string; phone: string; email: string; event: string; eventDate: string | null; venue: string; notes: string; status: string; submittedAt: string; items: RequestItem[] }

type QuoteItem = { sku: string; name: string; category: string; quantity: number; unitPrice: number }
/** What a customer sees. The server never sends them the fields added in Quote. */
export type PublicQuote = { id: string; requestId: string; customer: string; event: string; items: QuoteItem[]; charge: number; discount: number; tax: number; total: number; advancePercent: number; validity: string; terms: string; status: string }
export type Quote = PublicQuote & { token: string; internalNotes: string; createdAt: string }
/** prices maps a request item's id to its unit price. The server works out the total. */
export type QuoteInput = { requestId: string; prices: Record<string, number>; charge: number; discount: number; tax: number; advancePercent: number; validity: string; terms: string; internalNotes: string; status: "Quotation draft" | "Quotation sent" }

export type DashboardData = { products: Product[]; categories: Category[]; requests: Request[]; quotations: Quote[] }

export const money = (value: number) => `₹${value.toLocaleString("en-IN", { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 })}`
export const priceLabel = (price: number | null) => price === null ? "Ask price" : money(price)
export const day = (value: string) => new Date(value.length === 10 ? `${value}T12:00:00` : value).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })
export const eventDay = (value: string | null) => value ? day(value) : "To be confirmed"

export function askOnWhatsApp(product: Product) {
  const label = `“${product.name}”${product.sku ? ` (${product.sku})` : ""}`
  const text = product.price === null ? `Hello ${business.name}! What is the price of ${label}?` : `Hello ${business.name}! I have a question about ${label}, listed at ${money(product.price)}.`
  return `https://wa.me/${business.whatsapp}?text=${encodeURIComponent(text)}`
}
