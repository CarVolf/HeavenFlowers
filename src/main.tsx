import React, { useEffect, useMemo, useState } from "react"
import { createRoot } from "react-dom/client"
import { Toaster, toast } from "@medusajs/ui"
import { refreshCustomerActivity, saveQuotation, saveState, setRequestStatus, syncAll } from "./api"
import { DashboardGate } from "./auth"
import { PublicCatalog, PublicQuotation } from "./catalog"
import { CategoriesPage, Overview, ProductsPage, QuotationsPage, RequestsPage, Shell } from "./dashboard"
import {
  initialRequests, loadCategories, loadCustomerRequests, loadProducts,
  type CatalogProduct, type NewQuote, type Request, type Section,
} from "./data"
import { CreateModal, RequestDetailsModal } from "./dialogs"
import { ShareCatalog } from "./share"
import "./styles.css"

function App({ username, onSignOut }: { username: string; onSignOut: () => void }) {
  const [section, setSection] = useState<Section>("Overview")
  const [requests, setRequests] = useState<Request[]>(() => [...loadCustomerRequests(), ...initialRequests])
  const [filter, setFilter] = useState("All requests")
  const [search, setSearch] = useState("")
  const [modal, setModal] = useState(false)
  const [activeRequest, setActiveRequest] = useState<Request | null>(null)
  const [shareOpen, setShareOpen] = useState(false)
  const [, refreshCatalog] = useState(0)
  const [productFilter, setProductFilter] = useState("All products")

  const visibleRequests = useMemo(() => requests.filter((request) => {
    const matchesFilter = filter === "All requests" || request.status === filter
    const query = search.toLowerCase()
    return matchesFilter && `${request.name} ${request.id} ${request.event}`.toLowerCase().includes(query)
  }), [requests, filter, search])

  const notify = (message: string) => { toast.success(message) }
  const notifyError = (message: string) => { toast.error(message) }
  const reload = () => { setRequests([...loadCustomerRequests(), ...initialRequests]); refreshCatalog(v => v + 1) }
  /** The built-in example requests exist only on screen; real ones are saved by the server. */
  const updateStatus = async (id: string, status: string) => {
    try {
      if (loadCustomerRequests().some(r => r.id === id)) { await setRequestStatus(id, status); await refreshCustomerActivity(); reload() }
      else setRequests(current => current.map(r => r.id === id ? { ...r, status } : r))
      setActiveRequest(current => current?.id === id ? { ...current, status } : current)
      notify(`Request marked ${status.toLowerCase()}`)
    } catch (error) { notifyError((error as Error).message) }
  }
  const storeQuotation = async (quote: NewQuote) => {
    try {
      await saveQuotation(quote); await refreshCustomerActivity(); reload()
      notify(quote.status === "Quotation sent" ? "Quotation marked sent" : "Quotation draft saved")
      return true
    } catch (error) { notifyError((error as Error).message); return false }
  }
  useEffect(() => {
    void syncAll().then(reload).catch(() => { /* Keep the local browser cache available if the API is offline. */ })
    const refresh = () => { void refreshCustomerActivity().then(reload).catch(() => {}) }
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener("focus", refresh)
    window.addEventListener("storage", reload)
    return () => { window.clearInterval(timer); window.removeEventListener("focus", refresh); window.removeEventListener("storage", reload) }
  }, [])

  return <>
    <Shell section={section} onNavigate={setSection} notify={notify} username={username} onSignOut={onSignOut} onShare={() => setShareOpen(true)}>
      {section === "Overview" && <Overview username={username} requests={visibleRequests} allRequests={requests} onNavigate={setSection} onReview={id => void updateStatus(id, "Under review")} onOpenRequest={setActiveRequest} />}
      {section === "Requests" && <RequestsPage requests={visibleRequests} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} onReview={id => void updateStatus(id, "Under review")} onOpenRequest={setActiveRequest} />}
      {section === "Products" && <ProductsPage filter={productFilter} setFilter={setProductFilter} search={search} setSearch={setSearch} onAdd={() => setModal(true)} onToggle={(sku) => { const next=loadProducts().map(p=>p.sku===sku?{...p,state:p.state==="Active"?"Inactive":"Active"}:p); saveState("everly-products",JSON.stringify(next)); refreshCatalog(v=>v+1); notify("Product status updated") }} />}
      {section === "Categories" && <CategoriesPage onAdd={() => setModal(true)} onDelete={(name)=>{ const productsInCategory=loadProducts().some(p=>p.category===name); if(productsInCategory){notifyError("Remove or reassign products before deleting this category");return} saveState("everly-categories",JSON.stringify(loadCategories().filter(c=>c.name!==name))); refreshCatalog(v=>v+1); notify("Category deleted") }} />}
      {section === "Quotations" && <QuotationsPage onNavigate={setSection} />}
    </Shell>
    <Toaster />
    {shareOpen && <ShareCatalog onClose={() => setShareOpen(false)} notify={notify} notifyError={notifyError} />}
    {modal && <CreateModal section={section} onClose={() => setModal(false)} onSave={(data) => { if(section === "Products"){ const current = loadProducts(); if(current.some(p=>p.sku.toLowerCase()===data.sku?.toLowerCase())){notifyError("That SKU is already in use");return} const product = { name:data.name, description:data.description, category:data.category, sku:data.sku, price:data.priceDisplay === "Request a quote" ? "Request a quote" : `₹${Number(data.price||0).toLocaleString("en-IN")}`, image:"photo-1519741497674-611481863552", state:"Active", createdAt:new Date().toISOString() } as CatalogProduct; saveState("everly-products",JSON.stringify([product,...current])); } else { const current=loadCategories(); if(current.some(c=>c.name.toLowerCase()===data.name.toLowerCase())){notifyError("That category already exists");return} const next={name:data.name,count:0,color:"#f1ebe4",icon:"✿"};saveState("everly-categories",JSON.stringify([next,...current])); } setModal(false); refreshCatalog(v=>v+1); notify(`${section === "Products" ? "Product" : "Category"} saved successfully`) }} />}
    {activeRequest && <RequestDetailsModal request={activeRequest} onClose={() => setActiveRequest(null)} onUpdateStatus={status => void updateStatus(activeRequest.id, status)} onSaveQuotation={storeQuotation} />}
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
