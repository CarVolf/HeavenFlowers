import React, { useEffect, useState } from "react"
import { Badge, Button, Container, Divider, Drawer, FocusModal, Heading, IconBadge, IconButton, InlineTip, Input, Select, Table, Tabs, Text, Textarea } from "@medusajs/ui"
import { ArrowDownMini, ChatBubble, CheckCircleSolid, Minus, Phone, Plus, QuestionMarkCircle, ShoppingBag, Trash } from "@medusajs/icons"
import { submitEnquiry } from "./api"
import { askOnWhatsApp, business, day, money, priceLabel, type Product, type PublicQuote } from "./data"
import { Brand, EmptyState, Field, Section, Status } from "./ui"

const page = "mx-auto w-full max-w-[1200px] px-4 sm:px-6"
const occasions = ["Wedding", "Engagement", "Birthday", "Corporate event", "Other celebration"]

function PhoneLink() {
  return <a href={business.phoneLink} className="text-ui-fg-interactive transition-fg hover:text-ui-fg-interactive-hover">{business.phone}</a>
}

function PublicFooter() {
  return <footer className="border-t border-ui-border-base bg-ui-bg-base"><div className={`${page} flex flex-wrap items-center justify-between gap-3 py-6`}><Brand /><Text size="small" className="text-ui-fg-subtle">Call <PhoneLink /> · © 2025 {business.name}</Text></div></footer>
}

function Stepper({ name, quantity, onChange }: { name: string; quantity: number; onChange: (quantity: number) => void }) {
  return <div className="flex items-center gap-x-2"><IconButton type="button" size="small" aria-label={`Remove one ${name}`} onClick={() => onChange(quantity - 1)}><Minus /></IconButton><Text size="small" weight="plus" className="min-w-5 text-center" aria-live="polite">{quantity}</Text><IconButton type="button" size="small" aria-label={`Add one ${name}`} onClick={() => onChange(quantity + 1)}><Plus /></IconButton></div>
}

export function PublicCatalog() {
  const [products, setProducts] = useState<Product[]>([])
  const [catalogState, setCatalogState] = useState<"loading" | "ready" | "error">("loading")
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState("")
  useEffect(() => {
    // Customers only ever receive active products.
    fetch("/api/public/catalog").then(r => { if (!r.ok) throw new Error(); return r.json() })
      .then((data: { products: Product[] }) => { setProducts(data.products); setCatalogState("ready") })
      .catch(() => setCatalogState("error"))
  }, [])
  const [search, setSearch] = useState("")
  const [category, setCategory] = useState("All pieces")
  const [selected, setSelected] = useState<Record<number, number>>({})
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
  const filtered = products.filter(p => (category === "All pieces" || p.category === category) && `${p.name} ${p.sku} ${p.category}`.toLowerCase().includes(search.toLowerCase()))
  const chosen = products.filter(p => selected[p.id])
  const updateQuantity = (id: number, amount: number) => setSelected(current => {
    const next = { ...current }
    if (amount < 1) delete next[id]; else next[id] = amount
    return next
  })
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting || !chosen.length || !customerName.trim() || !customerPhone.trim()) return
    setSubmitting(true); setSubmitError("")
    try {
      // The server assigns the reference, so simultaneous customers never overwrite each other.
      const saved = await submitEnquiry({
        name: customerName, phone: customerPhone, email: customerEmail, venue, notes, eventType, eventDate,
        items: chosen.map(p => ({ id: p.id, quantity: selected[p.id] })),
      })
      setRequestId(saved.id); setFormOpen(false)
      setDrawerOpen(true) // shows the confirmation and reference number
    } catch (error) {
      setSubmitError(`${(error as Error).message} You can also call us on ${business.phone}.`)
    } finally {
      setSubmitting(false)
    }
  }
  const categories = ["All pieces", ...new Set(products.map(p => p.category).filter(Boolean))]
  const closeSelection = (open: boolean) => {
    setDrawerOpen(open)
    if (!open && requestId) { setRequestId(""); setSelected({}) }
  }
  return <div className="min-h-screen">
    <header className="sticky top-0 z-10 border-b border-ui-border-base bg-ui-bg-base"><div className={`${page} flex items-center justify-between gap-3 py-3`}><a href="/catalog" className="rounded-md outline-hidden focus-visible:shadow-borders-focus"><Brand /></a><nav className="hidden gap-x-1 md:flex">{[["Collections", "#collections"], ["Our approach", "#about"], ["Get in touch", "#contact"]].map(([label, href]) => <Button key={href} asChild size="small" variant="transparent"><a href={href}>{label}</a></Button>)}</nav><Button size="small" variant="secondary" onClick={() => setDrawerOpen(true)}><ShoppingBag />Your selection{count > 0 && <Badge size="2xsmall">{count}</Badge>}</Button></div></header>
    <main className={`${page} flex flex-col gap-y-16 py-8 sm:py-12`}>
      <section className="grid items-center gap-8 lg:grid-cols-2"><div className="flex flex-col items-start gap-y-5"><Badge size="small">Weddings · Gatherings · Moments</Badge><h1 className="h1-webs font-sans">Made for the moments that matter.</h1><Text size="large" className="max-w-md text-ui-fg-subtle">Thoughtful details, beautiful settings, and celebrations that feel unmistakably yours.</Text><div className="flex flex-wrap gap-2"><Button asChild size="large"><a href="#collections">Explore our collection<ArrowDownMini /></a></Button><Button asChild size="large" variant="secondary"><a href={business.phoneLink}><Phone />{business.phone}</a></Button></div></div><img src="https://images.unsplash.com/photo-1519741497674-611481863552?auto=format&fit=crop&w=1400&q=80" alt="A bridal bouquet of roses and greenery" className="aspect-[4/3] w-full rounded-lg object-cover shadow-elevation-card-rest" /></section>
      <section id="about" className="scroll-mt-20"><Container className="grid gap-4 p-6 sm:p-8 md:grid-cols-2"><Heading level="h1">Beautifully considered. Entirely you.</Heading><Text className="text-ui-fg-subtle">From the first bloom to the final candle, we create warm, thoughtful spaces for the days you’ll remember forever. Explore a few of our favourite pieces and tell us what you’re dreaming of.</Text></Container></section>
      <section id="collections" className="scroll-mt-20"><Tabs value={category} onValueChange={setCategory} className="flex flex-col gap-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3"><div><Heading level="h1">The {business.name} collection</Heading><Text size="small" className="text-ui-fg-subtle">Browse the pieces that make a celebration yours.</Text></div><div className="w-full sm:w-64"><Input type="search" aria-label="Search the collection" placeholder="Search the collection" value={search} onChange={e => setSearch(e.target.value)} /></div></div>
        <Tabs.List className="overflow-x-auto p-0.5">{categories.map(item => <Tabs.Trigger key={item} value={item} className="shrink-0">{item}</Tabs.Trigger>)}</Tabs.List>
        <Tabs.Content value={category}>{filtered.length ? <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{filtered.map(p => <Container key={p.id} className="flex flex-col overflow-hidden p-0"><img src={p.image} alt={p.name} loading="lazy" className="aspect-square w-full object-cover" /><div className="flex flex-1 flex-col gap-y-4 p-4"><div className="flex items-start justify-between gap-3"><div><Heading level="h2">{p.name}</Heading><Text size="small" className="text-ui-fg-subtle">{[p.category, p.sku].filter(Boolean).join(" · ")}</Text></div><Text size="small" weight="plus" className="whitespace-nowrap">{priceLabel(p.price)}</Text></div>{p.description && <Text size="small" className="whitespace-pre-line text-ui-fg-subtle">{p.description}</Text>}<div className="mt-auto flex flex-col gap-y-2"><Button asChild variant={p.price === null ? "primary" : "secondary"} className="w-full"><a href={askOnWhatsApp(p)} target="_blank" rel="noreferrer" aria-label={`${p.price === null ? "Ask the price of" : "Ask about"} ${p.name} on WhatsApp`}><ChatBubble />{p.price === null ? "Ask price on WhatsApp" : "Ask on WhatsApp"}</a></Button><div className="flex h-8 items-center justify-center">{selected[p.id] ? <Stepper name={p.name} quantity={selected[p.id]} onChange={n => updateQuantity(p.id, n)} /> : <Button variant="secondary" className="w-full" aria-label={`Add ${p.name} to selection`} onClick={() => updateQuantity(p.id, 1)}><Plus />Add to selection</Button>}</div></div></div></Container>)}</div> : <Container>{catalogState === "loading" ? <EmptyState title="Loading the collection…" hint="This only takes a moment." /> : catalogState === "error" ? <EmptyState title="We couldn’t load the collection" hint={`Please refresh the page, or call us on ${business.phone}.`} /> : <EmptyState title="No pieces found" hint="Try another search or category." />}</Container>}</Tabs.Content>
      </Tabs></section>
      <section id="contact" className="scroll-mt-20"><Container className="flex flex-wrap items-center justify-between gap-4 p-6 sm:p-8"><div><Heading level="h1">Have something lovely in mind?</Heading><Text className="text-ui-fg-subtle">Share a little about your celebration and our team will help bring it to life. Or call us on <PhoneLink />.</Text></div><Button size="large" onClick={() => setDrawerOpen(true)}>Start your enquiry</Button></Container></section>
    </main>
    <PublicFooter />

    <Drawer open={drawerOpen} onOpenChange={closeSelection}><Drawer.Content className="z-50" overlayProps={{ className: "z-40" }} aria-describedby={undefined}>
      <Drawer.Header><Drawer.Title>{requestId ? "Enquiry received" : `Your selection (${count})`}</Drawer.Title></Drawer.Header>
      {requestId ? <><Drawer.Body className="flex flex-1 flex-col items-center justify-center gap-y-3 text-center"><CheckCircleSolid className="text-ui-tag-green-icon" /><Heading level="h1">Thank you, {customerName.trim().split(" ")[0]}.</Heading><Text size="small" className="max-w-xs text-ui-fg-subtle">Your request is with our studio team. We’ll be in touch soon to dream up something lovely together.</Text><Badge>Reference {requestId}</Badge></Drawer.Body><Drawer.Footer><Button onClick={() => closeSelection(false)}>Back to the collection</Button></Drawer.Footer></>
      : chosen.length === 0 ? <><Drawer.Body className="flex flex-1 items-center justify-center"><EmptyState title="Nothing selected yet" hint="Add a few pieces and we’ll help you bring them together." /></Drawer.Body><Drawer.Footer><Button variant="secondary" onClick={() => setDrawerOpen(false)}>Explore the collection</Button></Drawer.Footer></>
      : <><Drawer.Body className="flex-1 divide-y divide-ui-border-base overflow-y-auto py-0">{chosen.map(p => <div key={p.id} className="flex items-center gap-x-4 py-4"><img src={p.image} alt="" className="size-16 shrink-0 rounded-md object-cover shadow-elevation-card-rest" /><div className="min-w-0 flex-1"><Text size="small" weight="plus">{p.name}</Text><Text size="small" className="text-ui-fg-subtle">{priceLabel(p.price)}</Text></div><Stepper name={p.name} quantity={selected[p.id]} onChange={n => updateQuantity(p.id, n)} /><IconButton size="small" variant="transparent" aria-label={`Remove ${p.name}`} onClick={() => updateQuantity(p.id, 0)}><Trash /></IconButton></div>)}</Drawer.Body><Drawer.Footer className="flex-wrap"><Text size="small" className="w-full text-ui-fg-subtle">Prices shown are indicative. We’ll tailor a quotation to your celebration.</Text><Button onClick={() => { setDrawerOpen(false); setFormOpen(true) }}>Continue with enquiry</Button></Drawer.Footer></>}
    </Drawer.Content></Drawer>

    <FocusModal open={formOpen} onOpenChange={setFormOpen}><FocusModal.Content className="z-50" overlayProps={{ className: "z-40" }}><form onSubmit={submit} className="flex h-full flex-col overflow-hidden">
      <FocusModal.Header />
      <FocusModal.Body className="flex-1 overflow-y-auto"><div className="mx-auto flex w-full max-w-xl flex-col gap-y-5 px-4 py-10">
        <div><FocusModal.Title asChild><Heading level="h1">Tell us a little about your day</Heading></FocusModal.Title><FocusModal.Description className="txt-small text-ui-fg-subtle">We’ll be in touch to make a plan together.</FocusModal.Description></div>
        <Field label="Your name">{id => <Input id={id} required autoComplete="name" value={customerName} onChange={e => setCustomerName(e.target.value)} placeholder="Full name" />}</Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Phone number">{id => <Input id={id} type="tel" required autoComplete="tel" value={customerPhone} onChange={e => setCustomerPhone(e.target.value)} placeholder="+91 00000 00000" />}</Field>
          <Field label="Email address (optional)">{id => <Input id={id} type="email" autoComplete="email" value={customerEmail} onChange={e => setCustomerEmail(e.target.value)} placeholder="you@example.com" />}</Field>
          <Field label="Celebration (optional)">{id => <Select value={eventType} onValueChange={setEventType}><Select.Trigger id={id}><Select.Value placeholder="Select occasion" /></Select.Trigger><Select.Content className="z-[60]">{occasions.map(item => <Select.Item key={item} value={item}>{item}</Select.Item>)}</Select.Content></Select>}</Field>
          <Field label="Event date (optional)">{id => <Input id={id} type="date" value={eventDate} onChange={e => setEventDate(e.target.value)} />}</Field>
        </div>
        <Field label="Venue or city (optional)">{id => <Input id={id} value={venue} onChange={e => setVenue(e.target.value)} placeholder="Where will the magic happen?" />}</Field>
        <Field label="A note for our team (optional)">{id => <Textarea id={id} value={notes} onChange={e => setNotes(e.target.value)} placeholder="Anything you would love us to know..." />}</Field>
        {submitError && <div role="alert"><InlineTip variant="error" label="Not sent">{submitError}</InlineTip></div>}
        <Text size="xsmall" className="text-ui-fg-muted">Your details are only shared with the {business.name} team.</Text>
      </div></FocusModal.Body>
      <FocusModal.Footer><Button type="button" variant="secondary" onClick={() => { setFormOpen(false); setDrawerOpen(true) }}>Back</Button><Button type="submit" isLoading={submitting}>Send my enquiry</Button></FocusModal.Footer>
    </form></FocusModal.Content></FocusModal>
  </div>
}

export function PublicQuotation() {
  const token = new URLSearchParams(window.location.search).get("token") || ""
  const [quote, setQuote] = useState<PublicQuote | null>() // undefined while loading
  const [error, setError] = useState("")
  useEffect(() => {
    fetch(`/api/public/quotations/${encodeURIComponent(token)}`).then(r => r.ok ? r.json() : null).then(setQuote).catch(() => setQuote(null))
  }, [token])
  const [response, setResponse] = useState("")
  const header = <header className="border-b border-ui-border-base bg-ui-bg-base"><div className={`${page} py-3`}><a href="/catalog" className="inline-block rounded-md outline-hidden focus-visible:shadow-borders-focus"><Brand /></a></div></header>
  if (quote === undefined) return <div className="flex min-h-screen flex-col">{header}<EmptyState title="Loading your proposal…" hint="This only takes a moment." /></div>
  if (!quote) return <div className="flex min-h-screen flex-col">{header}<main className="flex flex-1 flex-col items-center justify-center gap-y-3 px-4 text-center"><IconBadge size="large"><QuestionMarkCircle /></IconBadge><Heading level="h1">This quotation link isn’t available</Heading><Text size="small" className="text-ui-fg-subtle">Ask the {business.name} team to share a current quotation link with you. Call <PhoneLink />.</Text><Button asChild variant="secondary"><a href="/catalog">Return to the collection</a></Button></main><PublicFooter /></div>
  const respond = async (status: string) => {
    setError("")
    try {
      const result = await fetch(`/api/quotations/${encodeURIComponent(token)}/respond`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) })
      if (!result.ok) throw new Error()
      setQuote(await result.json() as PublicQuote); setResponse(status)
    } catch {
      setResponse(""); setError(`We couldn’t record your response. Please try again, or call us on ${business.phone}.`)
    }
  }
  const subtotal = quote.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
  const totals = [["Subtotal", money(subtotal)], ["Additional charges", money(Number(quote.charge))], ["Discount", `− ${money(subtotal * quote.discount / 100)}`], ["Tax", `${quote.tax}%`]]
  return <div className="flex min-h-screen flex-col">{header}
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-y-3 px-4 py-8">
      <div className="mb-3"><Heading level="h1">Your celebration, our proposal</Heading><Text size="small" className="text-ui-fg-subtle">Prepared with care for {quote.customer}.</Text></div>
      <Section title={`Quotation ${quote.id}`} actions={<Status value={quote.status} />}>
        {[["Original request", quote.requestId], ["Celebration", quote.event], ["Valid until", day(quote.validity)]].map(([label, value]) => <div key={label} className="grid grid-cols-2 px-6 py-4"><Text size="small" weight="plus" className="text-ui-fg-subtle">{label}</Text><Text size="small">{value}</Text></div>)}
        <div className="relative overflow-x-auto"><Table><Table.Header><Table.Row><Table.HeaderCell>Piece</Table.HeaderCell><Table.HeaderCell>Qty</Table.HeaderCell><Table.HeaderCell>Unit price</Table.HeaderCell><Table.HeaderCell className="text-right">Amount</Table.HeaderCell></Table.Row></Table.Header><Table.Body>{quote.items.map(item => <Table.Row key={`${item.sku}${item.name}`}><Table.Cell className="py-3"><Text size="small" weight="plus" className="text-ui-fg-base">{item.name}</Text><Text size="xsmall">{[item.category, item.sku].filter(Boolean).join(" · ")}</Text></Table.Cell><Table.Cell>{item.quantity}</Table.Cell><Table.Cell>{money(Number(item.unitPrice))}</Table.Cell><Table.Cell className="text-right text-ui-fg-base">{money(Number(item.unitPrice) * item.quantity)}</Table.Cell></Table.Row>)}</Table.Body></Table></div>
        <div className="px-6 py-4"><dl className="txt-small ml-auto grid max-w-sm grid-cols-2 gap-y-2">{totals.map(([label, value]) => <React.Fragment key={label}><dt className="text-ui-fg-subtle">{label}</dt><dd className="text-right">{value}</dd></React.Fragment>)}</dl><Divider variant="dashed" className="my-3 ml-auto max-w-sm" /><div className="txt-medium-plus ml-auto flex max-w-sm justify-between"><span>Proposal total</span><span>{money(quote.total)}</span></div>{quote.advancePercent > 0 && <Text size="small" className="ml-auto mt-2 flex max-w-sm justify-between text-ui-fg-subtle"><span>Advance to confirm · {quote.advancePercent}%</span><span>{money(Math.round(quote.total * quote.advancePercent / 100))}</span></Text>}</div>
        <Text size="small" className="whitespace-pre-line px-6 py-4 text-ui-fg-subtle">{quote.terms || "Final details, availability and timings will be confirmed with our studio team."}</Text>
        <div className="flex flex-wrap items-center justify-end gap-2 bg-ui-bg-subtle px-6 py-4">{error && <Text size="small" role="alert" className="mr-auto text-ui-fg-error">{error}</Text>}{response && <Text size="small" role="status" className="mr-auto flex items-center gap-x-2"><CheckCircleSolid className="text-ui-tag-green-icon" />Your response has been recorded: {response.toLowerCase()}.</Text>}<Button variant="secondary" onClick={() => void respond("Revision requested")}>Request a change</Button><Button variant="secondary" onClick={() => void respond("Rejected")}>Decline</Button><Button onClick={() => void respond("Accepted")}>Accept proposal</Button></div>
      </Section>
    </main><PublicFooter />
  </div>
}
