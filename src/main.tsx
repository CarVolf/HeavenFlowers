import React, { useCallback, useEffect, useMemo, useState } from "react"
import { createRoot } from "react-dom/client"
import { Toaster, toast } from "@medusajs/ui"
import { addCategory, addProduct, deleteCategory, deleteProduct, loadDashboard, saveQuotation, setRequestStatus, updateProduct } from "./api"
import { DashboardGate } from "./auth"
import { PublicCatalog, PublicQuotation } from "./catalog"
import { CategoriesPage, Overview, ProductsPage, QuotationsPage, RequestsPage, Shell } from "./dashboard"
import type { DashboardData, Product, Section } from "./data"
import { CategoryForm, ProductForm, RequestDetails } from "./dialogs"
import { ShareCatalog } from "./share"
import { EmptyState } from "./ui"
import "./styles.css"

type Dialog = { kind: "product"; product?: Product } | { kind: "category" } | { kind: "share" } | { kind: "request"; id: string }

function App({ username, onSignOut }: { username: string; onSignOut: () => void }) {
  const [data, setData] = useState<DashboardData>()
  const [loadError, setLoadError] = useState("")
  const [section, setSection] = useState<Section>("Overview")
  const [dialog, setDialog] = useState<Dialog>()
  const [filter, setFilter] = useState("All requests")
  const [search, setSearch] = useState("")
  const [productFilter, setProductFilter] = useState("All products")
  const [productSearch, setProductSearch] = useState("")

  const refresh = useCallback(async () => {
    try { setData(await loadDashboard()); setLoadError("") } catch (error) { setLoadError((error as Error).message) }
  }, [])
  useEffect(() => {
    // Older versions kept customer details in this browser. The server holds everything now.
    for (const key of ["everly-products", "everly-categories", "everly-customer-requests", "everly-quotations", "hf-pending-sync"]) localStorage.removeItem(key)
    void refresh()
    // Customers send enquiries and answer quotations from their own devices, so keep looking for new ones.
    const timer = window.setInterval(() => void refresh(), 30000)
    const onFocus = () => void refresh()
    window.addEventListener("focus", onFocus)
    return () => { window.clearInterval(timer); window.removeEventListener("focus", onFocus) }
  }, [refresh])

  /** Runs a change, reloads, and reports the result. Returns false if it failed, so forms can stay open. */
  const run = async (change: Promise<unknown>, message: string) => {
    try { await change } catch (error) { toast.error((error as Error).message); return false }
    await refresh()
    toast.success(message)
    return true
  }

  const requests = data?.requests
  const visibleRequests = useMemo(() => (requests ?? []).filter(request =>
    (filter === "All requests" || request.status === filter) && `${request.name} ${request.id} ${request.event} ${request.phone}`.toLowerCase().includes(search.toLowerCase())), [requests, filter, search])
  const review = (id: string) => void run(setRequestStatus(id, "Under review"), "Request marked under review")
  const openRequest = (id: string) => setDialog({ kind: "request", id })
  const close = () => setDialog(undefined)
  const selected = dialog?.kind === "request" ? requests?.find(request => request.id === dialog.id) : undefined

  return <>
    <Shell section={section} onNavigate={setSection} notify={message => { toast.info(message) }} username={username} onSignOut={onSignOut} onShare={() => setDialog({ kind: "share" })} newRequests={(requests ?? []).filter(r => r.status === "New request").length}>
      {!data ? <EmptyState title={loadError ? "We couldn’t load your dashboard" : "Loading…"} hint={loadError || "This only takes a moment."} /> : <>
        {section === "Overview" && <Overview username={username} data={data} onNavigate={setSection} onAddProduct={() => setDialog({ kind: "product" })} onReview={review} onOpenRequest={openRequest} />}
        {section === "Requests" && <RequestsPage requests={visibleRequests} all={data.requests} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} onReview={review} onOpenRequest={openRequest} />}
        {section === "Products" && <ProductsPage products={data.products} filter={productFilter} setFilter={setProductFilter} search={productSearch} setSearch={setProductSearch}
          onAdd={() => setDialog({ kind: "product" })} onEdit={product => setDialog({ kind: "product", product })}
          onToggle={({ id, image: _, ...product }) => void run(updateProduct(id, { ...product, state: product.state === "Active" ? "Inactive" : "Active" }), product.state === "Active" ? "Hidden from customers" : "Shown to customers")}
          onDelete={product => void run(deleteProduct(product.id), "Product deleted")} />}
        {section === "Categories" && <CategoriesPage categories={data.categories} onAdd={() => setDialog({ kind: "category" })} onDelete={category => void run(deleteCategory(category.id), "Category deleted")} />}
        {section === "Quotations" && <QuotationsPage quotes={data.quotations} onNavigate={setSection} />}
      </>}
    </Shell>
    <Toaster />
    {dialog?.kind === "share" && <ShareCatalog onClose={close} notify={message => { toast.success(message) }} notifyError={message => { toast.error(message) }} />}
    {dialog?.kind === "category" && <CategoryForm onClose={close} onSave={name => run(addCategory(name), "Category added")} />}
    {dialog?.kind === "product" && data && <ProductForm product={dialog.product} categories={data.categories} onClose={close} onSave={input => dialog.product ? run(updateProduct(dialog.product.id, input), "Product updated") : run(addProduct(input), "Added to your catalog")} />}
    {selected && data && <RequestDetails key={selected.id} request={selected} quote={data.quotations.find(quote => quote.requestId === selected.id)} onClose={close} onUpdateStatus={status => void run(setRequestStatus(selected.id, status), `Request marked ${status.toLowerCase()}`)} onSaveQuotation={quote => run(saveQuotation(quote), quote.status === "Quotation sent" ? "Quotation marked sent" : "Quotation draft saved")} />}
  </>
}

/** Customer pages never mount the dashboard, so they never load studio data. */
function Root() {
  const path = window.location.pathname.replace(/\/+$/, "")
  if (path === "/catalog") return <PublicCatalog />
  if (path === "/quotation") return <PublicQuotation />
  return <DashboardGate>{(username, signOut) => <App username={username} onSignOut={signOut} />}</DashboardGate>
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><Root /></React.StrictMode>)
