import React, { useEffect, useMemo, useState } from "react"
import { createRoot } from "react-dom/client"
import { Toaster, toast } from "@medusajs/ui"
import { PublicCatalog, PublicQuotation } from "./catalog"
import { CategoriesPage, Overview, ProductsPage, QuotationsPage, RequestsPage, Shell } from "./dashboard"
import {
  initialRequests, loadCategories, loadCustomerRequests, loadProducts, persistedKeys, saveState,
  type CatalogProduct, type Request, type Section,
} from "./data"
import { CreateModal, RequestDetailsModal } from "./dialogs"
import "./styles.css"

function App() {
  const [section, setSection] = useState<Section>("Overview")
  const [requests, setRequests] = useState<Request[]>(() => [...loadCustomerRequests(), ...initialRequests])
  const [filter, setFilter] = useState("All requests")
  const [search, setSearch] = useState("")
  const [modal, setModal] = useState(false)
  const [activeRequest, setActiveRequest] = useState<Request | null>(null)
  const [catalogVersion, refreshCatalog] = useState(0)
  const [productFilter, setProductFilter] = useState("All products")

  const visibleRequests = useMemo(() => requests.filter((request) => {
    const matchesFilter = filter === "All requests" || request.status === filter
    const query = search.toLowerCase()
    return matchesFilter && `${request.name} ${request.id} ${request.event}`.toLowerCase().includes(query)
  }), [requests, filter, search])

  const notify = (message: string) => { toast.success(message) }
  const notifyError = (message: string) => { toast.error(message) }
  const changeStatus = (id: string) => {
    setRequests((current) => current.map((request) => request.id === id && request.status === "New request" ? { ...request, status: "Under review" } : request))
    notify("Request moved to under review")
  }
  useEffect(() => {
    const refreshRequests = () => setRequests([...loadCustomerRequests(), ...initialRequests])
    window.addEventListener("storage", refreshRequests)
    return () => window.removeEventListener("storage", refreshRequests)
  }, [])
  useEffect(() => {
    let cancelled = false
    void (async () => {
      try {
        for (const key of persistedKeys) {
          const response = await fetch(`/api/state/${encodeURIComponent(key)}`)
          if (!response.ok) continue
          const { value } = await response.json() as { value: string | null }
          if (cancelled) return
          const localValue = localStorage.getItem(key)
          if (value !== null) localStorage.setItem(key, value)
          else if (localValue !== null) saveState(key, localValue)
        }
        if (!cancelled) {
          setRequests([...loadCustomerRequests(), ...initialRequests])
          refreshCatalog(v => v + 1)
        }
      } catch { /* Keep the local browser cache available if the API is offline. */ }
    })()
    return () => { cancelled = true }
  }, [])

  if (window.location.pathname === "/catalog") return <PublicCatalog />
  // Keyed so the page re-reads the quotation once saved data has loaded from the API.
  if (window.location.pathname === "/quotation") return <PublicQuotation key={catalogVersion} />

  return <>
    <Shell section={section} onNavigate={setSection} notify={notify}>
      {section === "Overview" && <Overview requests={visibleRequests} allRequests={requests} onNavigate={setSection} onReview={changeStatus} onOpenRequest={setActiveRequest} />}
      {section === "Requests" && <RequestsPage requests={visibleRequests} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} onReview={changeStatus} onOpenRequest={setActiveRequest} />}
      {section === "Products" && <ProductsPage filter={productFilter} setFilter={setProductFilter} search={search} setSearch={setSearch} onAdd={() => setModal(true)} onToggle={(sku) => { const next=loadProducts().map(p=>p.sku===sku?{...p,state:p.state==="Active"?"Inactive":"Active"}:p); saveState("everly-products",JSON.stringify(next)); refreshCatalog(v=>v+1); notify("Product status updated") }} />}
      {section === "Categories" && <CategoriesPage onAdd={() => setModal(true)} onDelete={(name)=>{ const productsInCategory=loadProducts().some(p=>p.category===name); if(productsInCategory){notifyError("Remove or reassign products before deleting this category");return} saveState("everly-categories",JSON.stringify(loadCategories().filter(c=>c.name!==name))); refreshCatalog(v=>v+1); notify("Category deleted") }} />}
      {section === "Quotations" && <QuotationsPage onNavigate={setSection} />}
    </Shell>
    <Toaster />
    {modal && <CreateModal section={section} onClose={() => setModal(false)} onSave={(data) => { if(section === "Products"){ const current = loadProducts(); if(current.some(p=>p.sku.toLowerCase()===data.sku?.toLowerCase())){notifyError("That SKU is already in use");return} const product = { name:data.name, description:data.description, category:data.category, sku:data.sku, price:data.priceDisplay === "Request a quote" ? "Request a quote" : `₹${Number(data.price||0).toLocaleString("en-IN")}`, image:"photo-1519741497674-611481863552", state:"Active", createdAt:new Date().toISOString() } as CatalogProduct; saveState("everly-products",JSON.stringify([product,...current])); } else { const current=loadCategories(); if(current.some(c=>c.name.toLowerCase()===data.name.toLowerCase())){notifyError("That category already exists");return} const next={name:data.name,count:0,color:"#f1ebe4",icon:"✿"};saveState("everly-categories",JSON.stringify([next,...current])); } setModal(false); refreshCatalog(v=>v+1); notify(`${section === "Products" ? "Product" : "Category"} saved successfully`) }} />}
    {activeRequest && <RequestDetailsModal request={activeRequest} onClose={() => setActiveRequest(null)} onUpdateStatus={(status) => { const saved = loadCustomerRequests().map(r => r.id === activeRequest.id ? {...r, status} : r); saveState("everly-customer-requests", JSON.stringify(saved)); setRequests(current => current.map(r => r.id === activeRequest.id ? {...r, status} : r)); setActiveRequest(current => current ? {...current, status} : current); notify(`Request marked ${status.toLowerCase()}`) }} />}
  </>
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>)
