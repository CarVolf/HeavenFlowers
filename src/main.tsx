import React, { useEffect, useMemo, useState } from "react"
import { createRoot } from "react-dom/client"
import { Badge, Button, Input } from "@medusajs/ui"
import {
  ArrowDown, ArrowDownRight, ArrowUpRight, Bell, CalendarDays, Check, ChevronDown,
  ChevronLeft, ChevronRight, CircleHelp, ClipboardList, Clock3, Flower2, LayoutDashboard,
  LogOut, Menu, MoreHorizontal, Package, Plus, Search, Settings2, Sparkles, Tag,
  Users, X, type LucideIcon,
} from "lucide-react"
import "./styles.css"

type Section = "Overview" | "Requests" | "Products" | "Categories" | "Quotations"
type Request = { id: string; name: string; event: string; date: string; items: number; received: string; status: string; initials: string; color: string }
type CustomerSubmission = Request & { phone: string; email: string; venue: string; notes: string; eventType: string; submittedAt: string; selectedProducts: { sku: string; name: string; quantity: number; category: string }[] }

const persistedKeys = ["everly-products", "everly-categories", "everly-customer-requests", "everly-quotations"]
function saveState(key: string, value: string) {
  localStorage.setItem(key, value)
  void fetch(`/api/state/${encodeURIComponent(key)}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ value }) }).catch(() => {})
}

function loadCustomerRequests(): CustomerSubmission[] {
  try { return JSON.parse(localStorage.getItem("everly-customer-requests") || "[]") as CustomerSubmission[] } catch { return [] }
}

const initialRequests: Request[] = [
  { id: "EV-2025-084", name: "Aarav Mehta", event: "Wedding celebration", date: "18 Dec, 2025", items: 12, received: "2 hours ago", status: "New request", initials: "AM", color: "sand" },
  { id: "EV-2025-083", name: "Priya Sharma", event: "Engagement ceremony", date: "22 Dec, 2025", items: 8, received: "Yesterday", status: "Under review", initials: "PS", color: "rose" },
  { id: "EV-2025-082", name: "Nisha Kapoor", event: "Wedding reception", date: "04 Jan, 2026", items: 16, received: "Yesterday", status: "Quotation sent", initials: "NK", color: "sage" },
  { id: "EV-2025-081", name: "Rohan & Mira", event: "Intimate wedding", date: "11 Jan, 2026", items: 6, received: "Dec 12, 2025", status: "Accepted", initials: "RM", color: "lilac" },
  { id: "EV-2025-080", name: "Ishita Verma", event: "Mehendi brunch", date: "15 Jan, 2026", items: 9, received: "Dec 11, 2025", status: "New request", initials: "IV", color: "peach" },
]

const seedProducts = [
  { name: "The Garden Reverie", category: "Wedding Stage", sku: "WS-014", price: "₹1,85,000", image: "photo-1519741497674-611481863552", state: "Active" },
  { name: "Blush & Bloom Arch", category: "Flower Decoration", sku: "FL-028", price: "Request a quote", image: "photo-1490750967868-88aa4486c946", state: "Active" },
  { name: "Ivory Mandap Classic", category: "Mandap Decoration", sku: "MD-006", price: "₹2,40,000", image: "photo-1519225421980-715cb0215aed", state: "Active" },
  { name: "The Rosewood Table", category: "Table Decoration", sku: "TB-019", price: "₹18,500", image: "photo-1519167758481-83f550bb49b3", state: "Active" },
  { name: "Petal Pathway", category: "Entrance Decoration", sku: "EN-011", price: "Request a quote", image: "photo-1464366400600-7168b8af9bc3", state: "Active" },
  { name: "Golden Hour Lights", category: "Lighting & Props", sku: "LP-031", price: "₹32,000", image: "photo-1516450360452-9312f5e86fc7", state: "Inactive" },
]

const seedCategories = [
  { name: "Wedding Decoration", count: 24, color: "#f3e7e3", icon: "✳" },
  { name: "Flower Decoration", count: 18, color: "#e7eee5", icon: "❋" },
  { name: "Wedding Stage", count: 12, color: "#f2eddf", icon: "⌂" },
  { name: "Mandap Decoration", count: 9, color: "#eee8e2", icon: "❀" },
  { name: "Entrance Decoration", count: 14, color: "#f5eae9", icon: "✺" },
  { name: "Table Decoration", count: 16, color: "#e9edf0", icon: "✣" },
  { name: "Lighting & Props", count: 11, color: "#f4eddf", icon: "✧" },
  { name: "Corporate Events", count: 7, color: "#e8ebee", icon: "▧" },
]

type CatalogProduct = { name: string; category: string; sku: string; price: string; image: string; state: string; description?: string; createdAt?: string }
type CatalogCategory = { name: string; count: number; color: string; icon: string }
function loadProducts(): CatalogProduct[] { try { return JSON.parse(localStorage.getItem("everly-products") || "null") || seedProducts } catch { return seedProducts } }
function loadCategories(): CatalogCategory[] { try { return JSON.parse(localStorage.getItem("everly-categories") || "null") || seedCategories } catch { return seedCategories } }

const navItems: { name: Section; icon: LucideIcon }[] = [
  { name: "Overview", icon: LayoutDashboard }, { name: "Requests", icon: ClipboardList },
  { name: "Products", icon: Package }, { name: "Categories", icon: Tag }, { name: "Quotations", icon: Users },
]

function App() {
  const [section, setSection] = useState<Section>("Overview")
  const [requests, setRequests] = useState<Request[]>(() => [...loadCustomerRequests(), ...initialRequests])
  const [filter, setFilter] = useState("All requests")
  const [search, setSearch] = useState("")
  const [toast, setToast] = useState("")
  const [modal, setModal] = useState(false)
  const [activeRequest, setActiveRequest] = useState<Request | null>(null)
  const [, refreshCatalog] = useState(0)
  const [mobileOpen, setMobileOpen] = useState(false)
  const [productFilter, setProductFilter] = useState("All products")

  const visibleRequests = useMemo(() => requests.filter((request) => {
    const matchesFilter = filter === "All requests" || request.status === filter
    const query = search.toLowerCase()
    return matchesFilter && `${request.name} ${request.id} ${request.event}`.toLowerCase().includes(query)
  }), [requests, filter, search])

  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 2600) }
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

  const sidebar = <>
    <div className="brand"><div className="brand-mark"><Flower2 size={19} strokeWidth={1.6} /></div><div><div className="brand-name">everly<span>.</span></div><div className="brand-sub">EVENT STUDIO</div></div></div>
    <div className="workspace-switch"><div className="workspace-avatar">E</div><div className="workspace-copy"><b>Everly Events</b><span>Workspace</span></div><ChevronDown size={15} /></div>
    <div className="nav-label">WORKSPACE</div>
    <nav>{navItems.map(({ name, icon: Icon }) => <button key={name} className={`nav-item ${section === name ? "selected" : ""}`} onClick={() => { setSection(name); setMobileOpen(false) }}><Icon size={17} strokeWidth={1.8} /><span>{name}</span>{name === "Requests" && <i className="nav-count">8</i>}</button>)}</nav>
    <div className="sidebar-bottom"><button className="nav-item" onClick={() => notify("Settings are coming soon")}><Settings2 size={17} /><span>Settings</span></button><button className="nav-item" onClick={() => notify("Help center opened in a new tab")}><CircleHelp size={17} /><span>Help & support</span></button><div className="profile"><div className="profile-avatar">SR</div><div className="profile-copy"><b>Sana Rao</b><span>Studio owner</span></div><MoreHorizontal size={18} /></div></div>
  </>

  if (window.location.pathname === "/catalog") return <PublicCatalog />
  if (window.location.pathname === "/quotation") return <PublicQuotation />

  return <div className="app-shell">
    {mobileOpen && <button className="mobile-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation" />}
    <aside className={`sidebar ${mobileOpen ? "mobile-open" : ""}`}>{sidebar}<a className="catalog-link" href="/catalog" target="_blank" rel="noreferrer"><Sparkles size={14} />View customer catalog<ArrowUpRight size={13} /></a></aside>
    <main className="main-area">
      <header className="topbar"><div className="topbar-left"><button className="mobile-menu" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu size={19} /></button><span>Workspace</span><ChevronRight size={14} /><b>{section}</b></div><div className="topbar-right"><div className="today"><CalendarDays size={15} /><span>Monday, December 15</span></div><button className="icon-button notification" aria-label="Notifications" onClick={() => notify("You're all caught up")}><Bell size={17} /><i /></button><div className="top-avatar">SR</div></div></header>
      <div className="page-content">
        {section === "Overview" && <Overview requests={visibleRequests} allRequests={requests} onNavigate={setSection} onReview={changeStatus} onOpenRequest={setActiveRequest} />}
        {section === "Requests" && <RequestsPage requests={visibleRequests} filter={filter} setFilter={setFilter} search={search} setSearch={setSearch} onReview={changeStatus} onOpenRequest={setActiveRequest} />}
        {section === "Products" && <ProductsPage filter={productFilter} setFilter={setProductFilter} search={search} setSearch={setSearch} onAdd={() => setModal(true)} onToggle={(sku) => { const next=loadProducts().map(p=>p.sku===sku?{...p,state:p.state==="Active"?"Inactive":"Active"}:p); saveState("everly-products",JSON.stringify(next)); refreshCatalog(v=>v+1); notify("Product status updated") }} />}
        {section === "Categories" && <CategoriesPage onAdd={() => setModal(true)} onDelete={(name)=>{ const productsInCategory=loadProducts().some(p=>p.category===name); if(productsInCategory){notify("Remove or reassign products before deleting this category");return} saveState("everly-categories",JSON.stringify(loadCategories().filter(c=>c.name!==name))); refreshCatalog(v=>v+1); notify("Category deleted") }} />}
        {section === "Quotations" && <QuotationsPage onNavigate={setSection} />}
      </div>
    </main>
    {toast && <div className="toast"><Check size={16} />{toast}</div>}
    {modal && <CreateModal section={section} onClose={() => setModal(false)} onSave={(data) => { if(section === "Products"){ const current = loadProducts(); if(current.some(p=>p.sku.toLowerCase()===data.sku?.toLowerCase())){notify("That SKU is already in use");return} const product = { name:data.name, description:data.description, category:data.category, sku:data.sku, price:data.priceDisplay === "Request a quote" ? "Request a quote" : `₹${Number(data.price||0).toLocaleString("en-IN")}`, image:"photo-1519741497674-611481863552", state:"Active", createdAt:new Date().toISOString() } as CatalogProduct; saveState("everly-products",JSON.stringify([product,...current])); } else { const current=loadCategories(); if(current.some(c=>c.name.toLowerCase()===data.name.toLowerCase())){notify("That category already exists");return} const next={name:data.name,count:0,color:"#f1ebe4",icon:"✿"};saveState("everly-categories",JSON.stringify([next,...current])); } setModal(false); refreshCatalog(v=>v+1); notify(`${section === "Products" ? "Product" : "Category"} saved successfully`) }} />}
    {activeRequest && <RequestDetailsModal request={activeRequest} onClose={() => setActiveRequest(null)} onUpdateStatus={(status) => { const saved = loadCustomerRequests().map(r => r.id === activeRequest.id ? {...r, status} : r); saveState("everly-customer-requests", JSON.stringify(saved)); setRequests(current => current.map(r => r.id === activeRequest.id ? {...r, status} : r)); setActiveRequest(current => current ? {...current, status} : current); notify(`Request marked ${status.toLowerCase()}`) }} />}
  </div>
}

function PublicCatalog() {
  const products = loadProducts()
  const categories = loadCategories()
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("All pieces")
  const [selected, setSelected] = useState<Record<string, number>>({})
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [requestId, setRequestId] = useState("")
  const [customerName, setCustomerName] = useState("")
  const [customerPhone, setCustomerPhone] = useState("")
  const [customerEmail, setCustomerEmail] = useState("")
  const [eventType, setEventType] = useState("")
  const [eventDate, setEventDate] = useState("")
  const [venue, setVenue] = useState("")
  const [notes, setNotes] = useState("")
  const count = Object.values(selected).reduce((total, n) => total + n, 0)
  const filtered = products.filter(p => p.state === "Active" && (category === "All pieces" || p.category === category) && `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(search.toLowerCase()))
  const chosen = products.filter(p => selected[p.sku])
  const updateQuantity = (sku: string, amount: number) => setSelected(current => {
    const next = { ...current }
    if (amount < 1) delete next[sku]; else next[sku] = amount
    return next
  })
  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!chosen.length || !customerName.trim() || !customerPhone.trim()) return
    const id = `EV-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`
    const formattedDate = eventDate ? new Date(`${eventDate}T12:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "Date to be confirmed"
    const submittedAt = new Date().toISOString()
    const submission: CustomerSubmission = {
      id, name: customerName.trim(), event: eventType || "Celebration enquiry", date: formattedDate, items: count,
      received: "Just now", status: "New request", initials: customerName.trim().split(/\s+/).map(part => part[0]).slice(0, 2).join("").toUpperCase(),
      color: "sand", phone: customerPhone.trim(), email: customerEmail.trim(), venue: venue.trim(), notes: notes.trim(),
      eventType, submittedAt, selectedProducts: chosen.map(p => ({ sku: p.sku, name: p.name, quantity: selected[p.sku], category: p.category })),
    }
    const previous = loadCustomerRequests()
    saveState("everly-customer-requests", JSON.stringify([submission, ...previous]))
    setRequestId(id)
    setFormOpen(false)
    setDrawerOpen(false)
  }
  return <div className="catalog-shell">
    <header className="catalog-top"><a className="catalog-brand" href="/catalog"><span className="catalog-brand-mark"><Flower2 size={20} /></span><span><b>everly<span>.</span></b><small>EVENT STUDIO</small></span></a><nav><a href="#collections">Collections</a><a href="#about">Our approach</a><a href="#contact">Get in touch</a></nav><button className="selection-button" onClick={() => setDrawerOpen(true)}><ClipboardList size={16} />Your selection{count > 0 && <i>{count}</i>}</button></header>
    <section className="catalog-hero"><div className="hero-image"/><div className="hero-content"><span className="hero-kicker"><i/> WEDDINGS · GATHERINGS · MOMENTS</span><h1>Made for the<br/><em>moments</em> that matter.</h1><p>Thoughtful details, beautiful settings, and celebrations that feel unmistakably yours.</p><a href="#collections">Explore our collection <ArrowDown size={15}/></a></div><div className="hero-caption">A celebration by Everly Studio <span>01 / 04</span></div></section>
    <section className="catalog-intro" id="about"><div className="intro-mark"><Flower2 size={28} strokeWidth={1}/></div><div><span className="eyebrow">A LITTLE ABOUT US</span><h2>Beautifully considered.<br/><i>Entirely you.</i></h2></div><p>From the first bloom to the final candle, we create warm, thoughtful spaces for the days you’ll remember forever. Explore a few of our favourite pieces and tell us what you’re dreaming of.</p></section>
    <section className="catalog-collection" id="collections"><div className="catalog-section-head"><div><span className="eyebrow">THE EVERLY COLLECTION</span><h2>Find your feeling.</h2><p>Browse the pieces that make a celebration yours.</p></div><div className="catalog-search"><Search size={16}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search the collection"/></div></div><div className="category-pills"><button className={category === "All pieces" ? "active" : ""} onClick={()=>setCategory("All pieces")}>All pieces</button>{[...new Set(products.filter(p=>p.state === "Active").map(p=>p.category))].map(item=><button className={category === item ? "active" : ""} key={item} onClick={()=>setCategory(item)}>{item}</button>)}</div><div className="catalog-product-grid">{filtered.map((p,index)=><article className="catalog-product" key={p.sku}><button className="catalog-product-photo" style={{backgroundImage:`url(https://images.unsplash.com/${p.image}?auto=format&fit=crop&w=1000&q=85)`}} onClick={()=>updateQuantity(p.sku, (selected[p.sku]||0)+1)} aria-label={`Add ${p.name} to selection`}><span className="photo-index">0{index+1}</span><span className={`add-piece ${selected[p.sku]?"in-selection":""}`}>{selected[p.sku]?<><Check size={14}/> Added · {selected[p.sku]}</>:<><Plus size={14}/> Add to selection</>}</span></button><div className="catalog-product-copy"><div><span>{p.category}</span><h3>{p.name}</h3><small>{p.sku}</small></div><b>{p.price}</b></div></article>)}</div>{filtered.length===0&&<div className="catalog-empty">No pieces found in this collection yet.</div>}</section>
    <section className="catalog-cta" id="contact"><div className="cta-flower"><Flower2 size={54} strokeWidth={.8}/></div><div><span className="eyebrow">YOUR DAY, YOUR WAY</span><h2>Have something lovely<br/><i>in mind?</i></h2><p>Share a little about your celebration and our team will help bring it to life.</p></div><button onClick={()=>setDrawerOpen(true)}>Start your enquiry <ArrowUpRight size={15}/></button></section>
    <footer className="catalog-footer"><a className="catalog-brand" href="#"><span className="catalog-brand-mark"><Flower2 size={20}/></span><span><b>everly<span>.</span></b><small>EVENT STUDIO</small></span></a><p>Thoughtfully made for your most meaningful moments.</p><span>© 2025 Everly Event Studio</span></footer>
    {count>0&&<button className="floating-selection" onClick={()=>setDrawerOpen(true)}><ClipboardList size={16}/>{count} {count===1?"piece":"pieces"} selected <ArrowUpRight size={14}/></button>}
    {drawerOpen&&<div className="catalog-drawer-scrim" onMouseDown={e=>e.target===e.currentTarget&&setDrawerOpen(false)}><aside className="catalog-drawer"><div className="drawer-head"><div><span className="eyebrow">YOUR CELEBRATION</span><h2>Your selection <i>({count})</i></h2></div><button onClick={()=>setDrawerOpen(false)}><X size={19}/></button></div>{requestId?<div className="request-success"><div><Check size={27}/></div><span className="eyebrow">ENQUIRY RECEIVED</span><h2>Thank you, {customerName.split(" ")[0]}.</h2><p>Your request is with our studio team. We’ll be in touch soon to dream up something lovely together.</p><b>REFERENCE NUMBER <strong>{requestId}</strong></b><button onClick={()=>{setRequestId("");setSelected({});setDrawerOpen(false)}}>Back to the collection</button></div>:chosen.length===0?<div className="drawer-empty"><Flower2 size={30}/><h3>A little inspiration goes a long way.</h3><p>Add a few pieces to your selection and we’ll help you bring them together.</p><button onClick={()=>setDrawerOpen(false)}>Explore the collection</button></div>:<><div className="drawer-items">{chosen.map(p=><div className="drawer-item" key={p.sku}><div className="drawer-item-photo" style={{backgroundImage:`url(https://images.unsplash.com/${p.image}?auto=format&fit=crop&w=250&q=70)`}}/><div className="drawer-item-info"><b>{p.name}</b><span>{p.category} · {p.sku}</span><strong>{p.price}</strong><div className="quantity-stepper"><button onClick={()=>updateQuantity(p.sku,(selected[p.sku]||1)-1)}>−</button><span>{selected[p.sku]}</span><button onClick={()=>updateQuantity(p.sku,(selected[p.sku]||0)+1)}>+</button></div></div><button className="remove-item" onClick={()=>updateQuantity(p.sku,0)} aria-label="Remove item"><X size={15}/></button></div>)}</div><div className="drawer-bottom"><p>Prices shown are indicative. We’ll tailor a quotation to your celebration.</p><button onClick={()=>setFormOpen(true)}>Continue with enquiry <ArrowUpRight size={15}/></button></div></>}</aside></div>}
    {formOpen&&<div className="catalog-drawer-scrim" onMouseDown={e=>e.target===e.currentTarget&&setFormOpen(false)}><div className="enquiry-modal"><button className="enquiry-close" onClick={()=>setFormOpen(false)}><X size={18}/></button><span className="eyebrow">LET’S MAKE IT YOURS</span><h2>Tell us a little<br/><i>about your day.</i></h2><p>We’ll be in touch to make a plan together.</p><form onSubmit={submit}><label>Your name *<input required value={customerName} onChange={e=>setCustomerName(e.target.value)} placeholder="Full name"/></label><div className="enquiry-pair"><label>Phone number *<input required value={customerPhone} onChange={e=>setCustomerPhone(e.target.value)} placeholder="+91 00000 00000"/></label><label>Email address<input type="email" value={customerEmail} onChange={e=>setCustomerEmail(e.target.value)} placeholder="you@example.com"/></label></div><div className="enquiry-pair"><label>Celebration<select value={eventType} onChange={e=>setEventType(e.target.value)}><option value="">Select occasion</option><option>Wedding</option><option>Engagement</option><option>Birthday</option><option>Corporate event</option><option>Other celebration</option></select></label><label>Event date<input type="date" value={eventDate} onChange={e=>setEventDate(e.target.value)}/></label></div><label>Venue or city<input value={venue} onChange={e=>setVenue(e.target.value)} placeholder="Where will the magic happen?"/></label><label>A note for our team<textarea value={notes} onChange={e=>setNotes(e.target.value)} placeholder="Anything you would love us to know..."/></label><button className="submit-enquiry">Send my enquiry <ArrowUpRight size={15}/></button><small className="privacy-note">Your details are only shared with the Everly studio team.</small></form></div></div>}
  </div>
}

function PublicQuotation() {
  const token = new URLSearchParams(window.location.search).get("token") || ""
  const [quote, setQuote] = useState<any>(() => { try { return (JSON.parse(localStorage.getItem("everly-quotations") || "[]") as any[]).find(item => item.token === token) || null } catch { return null } })
  const [response, setResponse] = useState("")
  const respond = (status: string) => {
    const all: any[] = JSON.parse(localStorage.getItem("everly-quotations") || "[]")
    const next = all.map(item => item.token === token ? { ...item, status, customerRespondedAt: new Date().toISOString() } : item)
    saveState("everly-quotations", JSON.stringify(next))
    const requests = loadCustomerRequests().map(item => item.id === quote.requestId ? { ...item, status } : item)
    saveState("everly-customer-requests", JSON.stringify(requests))
    setQuote({ ...quote, status }); setResponse(status)
  }
  if (!quote) return <div className="quote-public-shell"><header className="quote-public-head"><a className="catalog-brand" href="/catalog"><span className="catalog-brand-mark"><Flower2 size={20}/></span><span><b>everly<span>.</span></b><small>EVENT STUDIO</small></span></a></header><div className="quote-public-not-found"><CircleHelp size={28}/><h1>This quotation link isn’t available.</h1><p>Ask the Everly studio team to share a current quotation link with you.</p><a href="/catalog">Return to the collection</a></div></div>
  return <div className="quote-public-shell"><header className="quote-public-head"><a className="catalog-brand" href="/catalog"><span className="catalog-brand-mark"><Flower2 size={20}/></span><span><b>everly<span>.</span></b><small>EVENT STUDIO</small></span></a><span>YOUR CELEBRATION, THOUGHTFULLY PLANNED</span></header><main className="quote-public-main"><div className="quote-public-intro"><span className="eyebrow">A PROPOSAL FOR YOU</span><h1>Something lovely<br/><i>is taking shape.</i></h1><p>Prepared with care for {quote.customer}.</p></div><section className="quote-public-sheet"><div className="public-quote-meta"><div><span>QUOTATION</span><b>{quote.id}</b></div><div><span>ORIGINAL REQUEST</span><b>{quote.requestId}</b></div><div><span>CELEBRATION</span><b>{quote.event}</b></div></div><h2>Your celebration, our proposal</h2><div className="public-quote-lines"><div className="public-quote-line public-quote-line-head"><span>PIECE</span><span>QTY</span><span>UNIT PRICE</span><span>AMOUNT</span></div>{quote.items.map((item: any)=><div className="public-quote-line" key={item.sku}><div><b>{item.name}</b><small>{item.category} · {item.sku}</small></div><span>{item.quantity}</span><span>₹{Number(item.unitPrice).toLocaleString("en-IN")}</span><b>₹{(Number(item.unitPrice)*item.quantity).toLocaleString("en-IN")}</b></div>)}</div><div className="public-quote-total"><span>Subtotal</span><b>₹{quote.items.reduce((sum: number,item:any)=>sum+item.quantity*item.unitPrice,0).toLocaleString("en-IN")}</b><span>Additional charges</span><b>₹{Number(quote.charge).toLocaleString("en-IN")}</b><span>Discount</span><b>− ₹{(quote.items.reduce((sum: number,item:any)=>sum+item.quantity*item.unitPrice,0)*quote.discount/100).toLocaleString("en-IN")}</b><span>Tax</span><b>{quote.tax}%</b><strong>Proposal total</strong><strong>₹{Number(quote.total).toLocaleString("en-IN")}</strong></div><p className="public-quote-terms">This proposal is prepared for your event based on the selected collection. Final details, availability, and timings will be confirmed with our studio team.</p>{response&&<div className="quote-response-note"><Check size={16}/>Your response has been recorded: {response.toLowerCase()}.</div>}<div className="quote-response-actions"><button onClick={()=>respond("Revision requested")}>Request a change</button><button onClick={()=>respond("Rejected")}>Decline proposal</button><button className="accept-quote" onClick={()=>respond("Accepted")}>Accept proposal <Check size={15}/></button></div></section></main><footer className="quote-public-foot">Everly Event Studio <span>Thoughtfully made for your most meaningful moments.</span></footer></div>
}

function PageHeading({ eyebrow, title, description, action, onAction }: { eyebrow: string; title: string; description: string; action?: string; onAction?: () => void }) {
  return <div className="page-heading"><div><div className="eyebrow">{eyebrow}</div><h1>{title}</h1><p>{description}</p></div>{action && <Button className="primary-action" onClick={onAction}><Plus size={16} />{action}</Button>}</div>
}

function Overview({ requests, allRequests, onNavigate, onReview, onOpenRequest }: { requests: Request[]; allRequests: Request[]; onNavigate: (section: Section) => void; onReview: (id: string) => void; onOpenRequest: (request: Request) => void }) {
  const metrics = [
    { label: "Total products", value: String(128 + Math.max(0,loadProducts().length-seedProducts.length)), delta: "+12 this month", icon: Package, color: "clay" },
    { label: "Active categories", value: String(Math.max(10,loadCategories().length)), delta: "Across 4 collections", icon: Tag, color: "sage" },
    { label: "New requests", value: String(allRequests.filter(r => r.status === "New request").length + 6), delta: "+3 since yesterday", icon: ClipboardList, color: "gold" },
    { label: "Quotations sent", value: "18", delta: "6 awaiting response", icon: Users, color: "blue" },
  ]
  return <>
    <PageHeading eyebrow="MONDAY, DECEMBER 15, 2025" title="Good morning, Sana" description="Here’s what’s happening at your studio today." action="New product" onAction={() => onNavigate("Products")} />
    <div className="metric-grid">{metrics.map(({ label, value, delta, icon: Icon, color }) => <div className="metric-card" key={label}><div className="metric-top"><span>{label}</span><div className={`metric-icon ${color}`}><Icon size={17} /></div></div><div className="metric-value">{value}</div><div className="metric-foot"><span className={label === "New requests" ? "positive" : "muted-dot"}>{label === "New requests" && <ArrowUpRight size={13} />}{delta}</span></div></div>)}</div>
    <div className="overview-grid"><section className="panel request-panel"><div className="panel-header"><div><h2>Recent requests</h2><p>Keep the conversation moving</p></div><button className="text-action" onClick={() => onNavigate("Requests")}>View all <ArrowUpRight size={14} /></button></div><div className="request-list">{requests.slice(0, 4).map((request) => <RequestRow key={request.id} request={request} onReview={onReview} />)}</div></section>
      <section className="panel activity-panel"><div className="panel-header"><div><h2>Studio activity</h2><p>A little snapshot of your week</p></div><button className="more-button"><MoreHorizontal size={18} /></button></div><div className="activity-chart"><div className="chart-y"><span>24</span><span>16</span><span>8</span><span>0</span></div><div className="chart-main"><div className="chart-guides"><i /><i /><i /><i /></div><div className="bars">{[[36, 28], [49, 39], [32, 46], [67, 53], [54, 71], [76, 57], [89, 69]].map((bar, index) => <div className="bar-pair" key={index}><i style={{ height: `${bar[0]}%` }} /><b style={{ height: `${bar[1]}%` }} /></div>)}</div><div className="chart-x"><span>Mon</span><span>Tue</span><span>Wed</span><span>Thu</span><span>Fri</span><span>Sat</span><span>Sun</span></div></div></div><div className="chart-legend"><span><i className="legend-rose" />Requests</span><span><i className="legend-stone" />Quotations</span><span className="chart-total">+18% <ArrowUpRight size={13} /> this week</span></div></section></div>
    <section className="panel table-panel"><div className="panel-header"><div><h2>Requests to follow up</h2><p>Your latest customer enquiries</p></div><button className="text-action" onClick={() => onNavigate("Requests")}>See all requests <ArrowUpRight size={14} /></button></div><RequestTable requests={requests.slice(0, 4)} onReview={onReview} onOpenRequest={onOpenRequest} /></section>
    <div className="bottom-grid"><section className="panel quote-summary"><div className="panel-header"><div><h2>Quotation pulse</h2><p>Where your proposals stand</p></div><button className="text-action" onClick={() => onNavigate("Quotations")}>Open quotations <ArrowUpRight size={14} /></button></div><div className="quote-stats"><div className="quote-stat"><span className="quote-dot draft" /> <div><b>Drafts</b><strong>04</strong></div></div><div className="quote-stat"><span className="quote-dot sent" /> <div><b>Awaiting response</b><strong>06</strong></div></div><div className="quote-stat"><span className="quote-dot accepted" /> <div><b>Accepted this month</b><strong>08</strong></div></div></div></section><section className="inspiration-card"><div className="inspiration-image" /><div className="inspiration-copy"><div className="eyebrow">A NOTE FOR YOU</div><h3>Thoughtful details make unforgettable days.</h3><button onClick={() => onNavigate("Products")}>Explore your collection <ArrowUpRight size={14} /></button></div><Sparkles className="sparkle" size={21} /></section></div>
  </>
}

function Status({ value }: { value: string }) {
  const color = value === "Accepted" ? "green" : value === "New request" || value === "Revision requested" ? "orange" : value === "Under review" ? "blue" : value === "Quotation sent" || value === "Sent" ? "purple" : value === "Rejected" || value === "Cancelled" ? "red" : "grey"
  return <Badge size="small" color={color} className="dashboard-status">{value}</Badge>
}

function RequestRow({ request, onReview }: { request: Request; onReview: (id: string) => void }) {
  return <div className="request-row"><div className={`client-avatar ${request.color}`}>{request.initials}</div><div className="request-person"><b>{request.name}</b><span>{request.event}</span></div><div className="request-meta"><span>{request.id}</span><span>{request.received}</span></div><Status value={request.status} /><button className="row-more" onClick={() => onReview(request.id)} title="Move to under review"><MoreHorizontal size={17} /></button></div>
}

function RequestTable({ requests, onReview, onOpenRequest }: { requests: Request[]; onReview: (id: string) => void; onOpenRequest: (request: Request) => void }) {
  return <div className="table-scroll"><table><thead><tr><th>REQUEST</th><th>EVENT</th><th>EVENT DATE</th><th>ITEMS</th><th>STATUS</th><th /></tr></thead><tbody>{requests.map(request => <tr key={request.id}><td><button className="table-client table-client-button" onClick={() => onOpenRequest(request)}><div className={`client-avatar ${request.color}`}>{request.initials}</div><div><b>{request.name}</b><span>{request.id}</span></div></button></td><td>{request.event}</td><td>{request.date}</td><td>{request.items} items</td><td><Status value={request.status} /></td><td><button className="row-more" onClick={() => onReview(request.id)} aria-label="Move request to review"><MoreHorizontal size={17} /></button></td></tr>)}</tbody></table></div>
}

function RequestDetailsModal({ request, onClose, onUpdateStatus }: { request: Request; onClose: () => void; onUpdateStatus: (status: string) => void }) {
  const saved = loadCustomerRequests().find(item => item.id === request.id)
  const items = saved?.selectedProducts ?? []
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(items.map(item => [item.sku, String(Math.round((Number(loadProducts().find(p => p.sku === item.sku)?.price.replace(/[^\d]/g, "")) || 0) / 1))])))
  const [charge, setCharge] = useState("0")
  const [discount, setDiscount] = useState("0")
  const [tax, setTax] = useState("0")
  const [advancePercent, setAdvancePercent] = useState("30")
  const [validity, setValidity] = useState("")
  const [terms, setTerms] = useState("A 30% advance confirms your booking. Final details and timings will be confirmed with our studio team.")
  const [internalNotes, setInternalNotes] = useState("")
  const [quotationId] = useState(`QT-${new Date().getFullYear()}-${String(Math.floor(100 + Math.random() * 900))}`)
  const subtotal = items.reduce((sum, item) => sum + (Number(prices[item.sku]) || 0) * item.quantity, 0)
  const discountAmount = subtotal * (Number(discount) || 0) / 100
  const taxAmount = (subtotal - discountAmount + (Number(charge) || 0)) * (Number(tax) || 0) / 100
  const total = subtotal - discountAmount + (Number(charge) || 0) + taxAmount
  const save = (status: "Quotation draft" | "Quotation sent") => {
    const all: any[] = JSON.parse(localStorage.getItem("everly-quotations") || "[]")
    const quote = { id: quotationId, requestId: request.id, customer: request.name, event: request.event, items: items.map(item => ({ ...item, unitPrice: Number(prices[item.sku]) || 0 })), charge: Number(charge) || 0, discount: Number(discount) || 0, tax: Number(tax) || 0, total, advancePercent: Number(advancePercent) || 0, advanceAmount: Math.round(total*(Number(advancePercent)||0)/100), validity: validity || new Date(Date.now()+7*86400000).toISOString().slice(0,10), terms, internalNotes, status, createdAt: new Date().toISOString(), token: crypto.randomUUID() }
    const index = all.findIndex(item => item.requestId === request.id)
    if (index >= 0) all[index] = quote; else all.unshift(quote)
    saveState("everly-quotations", JSON.stringify(all))
    onUpdateStatus(status)
    onClose()
  }
  return <div className="modal-backdrop request-detail-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className="request-detail-modal"><div className="request-detail-head"><div><span className="eyebrow">CUSTOMER REQUEST · {request.id}</span><h2>{request.name}</h2><div className="request-detail-sub">{request.event} <span>·</span> {request.date}</div></div><button onClick={onClose}><X size={18}/></button></div><div className="request-detail-scroll"><div className="request-detail-columns"><section><h3>Customer details</h3><dl><dt>Phone</dt><dd>{saved?.phone || "Not provided"}</dd><dt>Email</dt><dd>{saved?.email || "Not provided"}</dd><dt>Venue / city</dt><dd>{saved?.venue || "Not provided"}</dd><dt>Customer notes</dt><dd>{saved?.notes || "No additional notes"}</dd></dl></section><section><h3>Request status</h3><Status value={request.status}/><p className="detail-received">Received {saved ? new Date(saved.submittedAt).toLocaleString() : request.received}</p><div className="detail-status-actions"><button onClick={()=>onUpdateStatus("Under review")}>Mark under review</button><button onClick={()=>onUpdateStatus("Cancelled")}>Cancel request</button></div></section></div><section className="quote-builder"><div className="quote-builder-head"><div><h3>Quotation builder</h3><p>{items.length} requested items · Price each piece to prepare a proposal</p></div><span>{quotationId}</span></div>{items.length ? <div className="quote-lines"><div className="quote-line quote-line-heading"><span>REQUESTED PIECE</span><span>QTY</span><span>UNIT PRICE (₹)</span><span>LINE TOTAL</span></div>{items.map(item=><div className="quote-line" key={item.sku}><div><b>{item.name}</b><small>{item.category} · {item.sku}</small></div><span>{item.quantity}</span><input type="number" min="0" value={prices[item.sku] ?? ""} onChange={e=>setPrices(current=>({...current,[item.sku]:e.target.value}))} placeholder="Set price"/><strong>₹{((Number(prices[item.sku])||0)*item.quantity).toLocaleString("en-IN")}</strong></div>)}</div> : <div className="quote-no-items">This request was created before the public catalog was connected. Add products to the request before preparing its quotation.</div>}<div className="quote-adjustments"><label>Additional charges<input type="number" min="0" value={charge} onChange={e=>setCharge(e.target.value)}/></label><label>Discount (%)<input type="number" min="0" max="100" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>Tax (%)<input type="number" min="0" value={tax} onChange={e=>setTax(e.target.value)}/></label><label>Advance (%)<input type="number" min="0" max="100" value={advancePercent} onChange={e=>setAdvancePercent(e.target.value)}/></label><label>Valid until<input type="date" value={validity} onChange={e=>setValidity(e.target.value)}/></label></div><label className="quote-notes-label">Customer terms<textarea value={terms} onChange={e=>setTerms(e.target.value)}/></label><label className="quote-notes-label internal-note-label">Internal notes · admin only<textarea value={internalNotes} onChange={e=>setInternalNotes(e.target.value)} placeholder="Only visible to your team"/></label><div className="quote-total"><span>Subtotal</span><b>₹{subtotal.toLocaleString("en-IN")}</b><span>Additional charges</span><b>₹{(Number(charge)||0).toLocaleString("en-IN")}</b><span>Discount · {discount}%</span><b>− ₹{discountAmount.toLocaleString("en-IN")}</b><span>Tax · {tax}%</span><b>₹{taxAmount.toLocaleString("en-IN")}</b><strong>Quotation total</strong><strong>₹{total.toLocaleString("en-IN")}</strong><span>Advance · {advancePercent}%</span><b>₹{Math.round(total*(Number(advancePercent)||0)/100).toLocaleString("en-IN")}</b><span>Remaining</span><b>₹{(total-Math.round(total*(Number(advancePercent)||0)/100)).toLocaleString("en-IN")}</b></div></section></div><div className="request-detail-foot"><button onClick={()=>save("Quotation draft")}>Save quotation draft</button><button className="detail-send" disabled={!items.length||items.some(i=>!Number(prices[i.sku]))} onClick={()=>save("Quotation sent")}>Mark quotation sent <ArrowUpRight size={14}/></button></div></div></div>
}

function RequestsPage({ requests, filter, setFilter, search, setSearch, onReview, onOpenRequest }: { requests: Request[]; filter: string; setFilter: (value: string) => void; search: string; setSearch: (value: string) => void; onReview: (id: string) => void; onOpenRequest: (request: Request) => void }) {
  const tabs = ["All requests", "New request", "Under review", "Quotation sent", "Accepted"]
  return <><PageHeading eyebrow="CUSTOMER ENQUIRIES" title="Requests" description="Every celebration starts with a conversation." action="Export requests" onAction={() => { const rows = ["Request,Customer,Event,Date,Items,Status", ...requests.map(r => `${r.id},${r.name},${r.event},${r.date},${r.items},${r.status}`)].join("\n"); const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([rows], { type: "text/csv" })); a.download = "everly-requests.csv"; a.click() }} />
    <div className="panel full-table-panel"><div className="request-tabs">{tabs.map(tab => <button key={tab} className={filter === tab ? "active" : ""} onClick={() => setFilter(tab)}>{tab}{tab === "New request" && <i className="tab-number">8</i>}</button>)}</div><div className="list-toolbar"><div className="search-box"><Search size={16} /><Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search by name, request ID..." /></div><button className="filter-button" onClick={() => setFilter("All requests")}><Settings2 size={15} />Filters <ChevronDown size={14} /></button><div className="view-count">{requests.length} requests</div></div><RequestTable requests={requests} onReview={onReview} onOpenRequest={onOpenRequest} />{requests.length === 0 && <div className="empty-state"><ClipboardList size={24} /><b>No requests found</b><span>Try a different search or status filter.</span></div>}<div className="pagination"><span>Showing <b>{requests.length ? 1 : 0}–{requests.length}</b> of <b>{requests.length}</b> requests</span><div><button disabled><ChevronLeft size={15} /></button><button className="page-current">1</button><button>2</button><button>3</button><button><ChevronRight size={15} /></button></div></div></div>
  </>
}

function ProductsPage({ filter, setFilter, search, setSearch, onAdd, onToggle }: { filter: string; setFilter: (s: string) => void; search: string; setSearch: (s: string) => void; onAdd: () => void; onToggle: (sku: string) => void }) {
  const filtered = loadProducts().filter(product => (filter === "All products" || (filter === "Active" ? product.state === "Active" : product.state === "Inactive")) && `${product.name} ${product.sku} ${product.category}`.toLowerCase().includes(search.toLowerCase()))
  return <><PageHeading eyebrow="YOUR COLLECTION" title="Products" description="A considered collection for celebrations worth remembering." action="Add product" onAction={onAdd} /><div className="products-toolbar"><div className="product-tabs">{["All products", "Active", "Inactive"].map(tab => <button className={filter === tab ? "active" : ""} key={tab} onClick={() => setFilter(tab)}>{tab}{tab === "All products" && <i>{loadProducts().length}</i>}</button>)}</div><div className="search-box product-search"><Search size={16} /><Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search products..." /></div></div><div className="product-grid">{filtered.map(product => <article className="product-card" key={product.sku}><div className="product-image" style={{ backgroundImage: `url(https://images.unsplash.com/${product.image}?auto=format&fit=crop&w=900&q=80)` }}><span className={`product-state ${product.state === "Active" ? "is-active" : "is-inactive"}`}><i />{product.state}</span><button className="product-menu" onClick={()=>onToggle(product.sku)} title={`Set ${product.state === "Active" ? "inactive" : "active"}`}><MoreHorizontal size={18} /></button></div><div className="product-info"><div className="product-category">{product.category}</div><h3>{product.name}</h3><div className="product-footer"><span>{product.sku}</span><b>{product.price}</b></div></div></article>)}</div>{filtered.length === 0 && <div className="empty-state"><Package size={24} /><b>No products found</b><span>Try another search or filter.</span></div>}<div className="product-pagination"><span>Showing 1–{filtered.length} of {loadProducts().length} products</span><div><button><ChevronLeft size={15} /></button><button className="page-current">1</button><button>2</button><button>3</button><button>…</button><button>16</button><button><ChevronRight size={15} /></button></div></div></>
}

function CategoriesPage({ onAdd, onDelete }: { onAdd: () => void; onDelete: (name:string) => void }) {
  const list=loadCategories()
  return <><PageHeading eyebrow="COLLECTION ORGANISATION" title="Categories" description="Make it effortless for clients to find their kind of beautiful." action="New category" onAction={onAdd} /><div className="category-summary"><div><Tag size={17} /><span><b>{list.length} categories</b> · {list.length} active</span></div><span>Products across your collection</span></div><div className="category-grid">{list.map((category, index) => <article className="category-card" key={category.name}><div className="category-art" style={{ background: category.color }}><span>{category.icon}</span><button className="product-menu" title="Delete category (only if unused)" onClick={()=>onDelete(category.name)}><X size={15}/></button><div className={`category-art-img cat-img-${index%8}`} /></div><div className="category-info"><div><h3>{category.name}</h3><span>{loadProducts().filter(p=>p.category===category.name).length || category.count} products</span></div><Status value="Active" /></div></article>)}</div></>
}

function QuotationsPage({ onNavigate }: { onNavigate: (s: Section) => void }) {
  const savedQuotes = (() => { try { return JSON.parse(localStorage.getItem("everly-quotations") || "[]") as any[] } catch { return [] } })()
  const sampleQuotes = [["QT-2025-041", "Nisha Kapoor", "Wedding reception", "₹4,85,000", "28 Dec, 2025", "Sent"], ["QT-2025-040", "Rohan & Mira", "Intimate wedding", "₹2,42,500", "26 Dec, 2025", "Accepted"], ["QT-2025-039", "Priya Sharma", "Engagement ceremony", "₹1,76,000", "30 Dec, 2025", "Draft"], ["QT-2025-038", "Aarav Mehta", "Wedding celebration", "₹6,20,000", "02 Jan, 2026", "Sent"]]
  const quoteRows = [...savedQuotes.map(q => [q.id, q.customer, q.event, `₹${Number(q.total).toLocaleString("en-IN")}`, new Date(Date.now()+7*86400000).toLocaleDateString("en-IN",{day:"2-digit",month:"short",year:"numeric"}), q.status === "Quotation sent" ? "Sent" : q.status === "Quotation draft" ? "Draft" : q.status, q.token] as string[]), ...sampleQuotes]
  return <><PageHeading eyebrow="PRICING & PROPOSALS" title="Quotations" description="Personalised proposals, made with care." action="Create quotation" onAction={() => onNavigate("Requests")} /><div className="quote-metric-grid"><div className="quote-metric"><span>Awaiting response</span><b>{savedQuotes.filter(q=>q.status==="Quotation sent").length}</b><i>Sent to clients</i></div><div className="quote-metric"><span>Accepted this month</span><b>{savedQuotes.filter(q=>q.status==="Accepted").length}</b><i><ArrowUpRight size={13} /> Responses from clients</i></div><div className="quote-metric"><span>Draft quotations</span><b>{savedQuotes.filter(q=>q.status==="Quotation draft").length}</b><i>Ready for your review</i></div><div className="quote-metric"><span>Conversion rate</span><b>—</b><i>Based on sent proposals</i></div></div><section className="panel full-table-panel quote-table"><div className="panel-header"><div><h2>Recent quotations</h2><p>Your proposals at a glance</p></div><button className="filter-button"><CalendarDays size={15} />Last 30 days <ChevronDown size={14} /></button></div><div className="table-scroll"><table><thead><tr><th>QUOTATION</th><th>CUSTOMER</th><th>EVENT</th><th>AMOUNT</th><th>VALID UNTIL</th><th>STATUS</th><th /></tr></thead><tbody>{quoteRows.map(row => <tr key={row[0]}><td><b>{row[0]}</b></td><td>{row[1]}</td><td>{row[2]}</td><td className="amount-cell">{row[3]}</td><td>{row[4]}</td><td><Status value={row[5]} /></td><td>{row[6] ? <button className="text-action" onClick={()=>window.open(`/quotation?token=${row[6]}`,"_blank","noopener,noreferrer")} title="Preview customer quotation">Preview</button> : <button className="row-more"><MoreHorizontal size={17} /></button>}</td></tr>)}</tbody></table></div></section></>
}

function CreateModal({ section, onClose, onSave }: { section: Section; onClose: () => void; onSave: (data: { name: string; description: string; sku: string; category: string; price: string; priceDisplay: string }) => void }) {
  const isProduct = section === "Products"
  const categories = loadCategories()
  const [name,setName]=useState("")
  const [description,setDescription]=useState("")
  const [sku,setSku]=useState("")
  const [category,setCategory]=useState("")
  const [price,setPrice]=useState("")
  const [priceDisplay,setPriceDisplay]=useState("Visible price")
  const submit=(e:React.FormEvent)=>{e.preventDefault();onSave({name,description,sku,category,price,priceDisplay})}
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}><form className="modal" onSubmit={submit}><div className="modal-head"><div><div className="eyebrow">{isProduct ? "COLLECTION" : "ORGANISATION"}</div><h2>{isProduct ? "Add a product" : "New category"}</h2></div><button type="button" onClick={onClose} aria-label="Close"><X size={19} /></button></div><label>{isProduct ? "Product name" : "Category name"}<Input required value={name} onChange={e=>setName(e.target.value)} placeholder={isProduct ? "e.g. The Rose Garden Mandap" : "e.g. Floral Installations"} /></label>{isProduct && <><label>Short description<Input required value={description} onChange={e=>setDescription(e.target.value)} placeholder="A few words about this piece" /></label><div className="form-pair"><label>SKU<Input required value={sku} onChange={e=>setSku(e.target.value)} placeholder="e.g. MD-024" /></label><label>Category<select required value={category} onChange={e=>setCategory(e.target.value)}><option value="" disabled>Select category</option>{categories.map(c => <option key={c.name}>{c.name}</option>)}</select></label></div><div className="form-pair"><label>Price (INR)<Input type="number" min="0" required={priceDisplay === "Visible price"} value={price} onChange={e=>setPrice(e.target.value)} placeholder="0.00" /></label><label>Price display<select value={priceDisplay} onChange={e=>setPriceDisplay(e.target.value)}><option>Visible price</option><option>Request a quote</option></select></label></div></>}<label className="upload-field"><span>Product imagery <small>Up to 3 images · JPG, PNG, WebP</small></span><div><Plus size={18} /><span>Image upload next</span><small>Image storage isn’t connected yet</small></div></label><div className="modal-actions"><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" className="primary-action">{isProduct ? "Save product" : "Create category"}</Button></div></form></div>
}

createRoot(document.getElementById("root")!).render(<React.StrictMode><App /></React.StrictMode>)
