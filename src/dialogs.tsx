import React, { useState } from "react"
import { Badge, Button, Container, Drawer, FocusModal, Heading, Input, Select, Table, Text, Textarea } from "@medusajs/ui"
import { ArrowUpRightMini, Plus } from "@medusajs/icons"
import { loadCategories, loadCustomerRequests, loadProducts, money, saveState, type Request, type Section } from "./data"
import { Field, Status } from "./ui"

export function RequestDetailsModal({ request, onClose, onUpdateStatus }: { request: Request; onClose: () => void; onUpdateStatus: (status: string) => void }) {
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
  const advance = Math.round(total * (Number(advancePercent) || 0) / 100)
  const details = [["Phone", saved?.phone || "Not provided"], ["Email", saved?.email || "Not provided"], ["Venue / city", saved?.venue || "Not provided"], ["Customer notes", saved?.notes || "No additional notes"]]
  const adjustments = [
    { label: "Additional charges", type: "number", max: undefined, value: charge, set: setCharge },
    { label: "Discount (%)", type: "number", max: 100, value: discount, set: setDiscount },
    { label: "Tax (%)", type: "number", max: undefined, value: tax, set: setTax },
    { label: "Advance (%)", type: "number", max: 100, value: advancePercent, set: setAdvancePercent },
    { label: "Valid until", type: "date", max: undefined, value: validity, set: setValidity },
  ]
  const totals = [["Subtotal", money(subtotal)], ["Additional charges", money(Number(charge) || 0)], [`Discount · ${discount}%`, `− ${money(discountAmount)}`], [`Tax · ${tax}%`, money(taxAmount)]]
  return <FocusModal open onOpenChange={open => { if (!open) onClose() }}><FocusModal.Content className="z-50" overlayProps={{ className: "z-40" }}>
    <FocusModal.Header><Text size="small" className="text-ui-fg-subtle">Customer request · {request.id}</Text></FocusModal.Header>
    <FocusModal.Body className="flex-1 overflow-y-auto"><div className="mx-auto flex w-full max-w-4xl flex-col gap-y-6 px-4 py-8">
      <div><FocusModal.Title asChild><Heading level="h1">{request.name}</Heading></FocusModal.Title><FocusModal.Description className="txt-small text-ui-fg-subtle">{request.event} · {request.date}</FocusModal.Description></div>
      <div className="grid gap-4 md:grid-cols-2">
        <Container><Heading level="h2">Customer details</Heading><dl className="txt-small mt-3 grid grid-cols-[110px_1fr] gap-2">{details.map(([label, value]) => <React.Fragment key={label}><dt className="text-ui-fg-subtle">{label}</dt><dd className="break-words">{value}</dd></React.Fragment>)}</dl></Container>
        <Container><div className="flex items-center justify-between"><Heading level="h2">Request status</Heading><Status value={request.status} /></div><Text size="small" className="my-3 text-ui-fg-subtle">Received {saved ? new Date(saved.submittedAt).toLocaleString() : request.received}</Text><div className="flex gap-2"><Button size="small" variant="secondary" onClick={() => onUpdateStatus("Under review")}>Mark under review</Button><Button size="small" variant="danger" onClick={() => onUpdateStatus("Cancelled")}>Cancel request</Button></div></Container>
      </div>
      <Container className="overflow-hidden p-0">
        <div className="flex items-start justify-between gap-4 px-6 py-4"><div><Heading level="h2">Quotation builder</Heading><Text size="small" className="text-ui-fg-subtle">{items.length} requested items · Price each piece to prepare a proposal</Text></div><Badge size="small" className="shrink-0 whitespace-nowrap">{quotationId}</Badge></div>
        {items.length ? <div className="relative overflow-x-auto"><Table><Table.Header><Table.Row><Table.HeaderCell>Requested piece</Table.HeaderCell><Table.HeaderCell>Qty</Table.HeaderCell><Table.HeaderCell>Unit price (₹)</Table.HeaderCell><Table.HeaderCell className="text-right">Line total</Table.HeaderCell></Table.Row></Table.Header><Table.Body>{items.map(item => <Table.Row key={item.sku}><Table.Cell className="py-2"><Text size="small" weight="plus" className="text-ui-fg-base">{item.name}</Text><Text size="xsmall">{item.category} · {item.sku}</Text></Table.Cell><Table.Cell>{item.quantity}</Table.Cell><Table.Cell><Input type="number" size="small" min="0" className="w-32" aria-label={`Unit price for ${item.name}`} value={prices[item.sku] ?? ""} onChange={e => setPrices(current => ({ ...current, [item.sku]: e.target.value }))} placeholder="Set price" /></Table.Cell><Table.Cell className="text-right text-ui-fg-base">{money((Number(prices[item.sku]) || 0) * item.quantity)}</Table.Cell></Table.Row>)}</Table.Body></Table></div> : <Text size="small" className="mx-6 rounded-md bg-ui-bg-subtle p-4 text-ui-fg-subtle">This request was created before the public catalog was connected. Add products to the request before preparing its quotation.</Text>}
        <div className="grid grid-cols-2 gap-3 px-6 pt-5 md:grid-cols-5">{adjustments.map(({ label, type, max, value, set }) => <Field key={label} label={label}>{id => <Input id={id} type={type} size="small" min={type === "number" ? 0 : undefined} max={max} value={value} onChange={e => set(e.target.value)} />}</Field>)}</div>
        <div className="flex flex-col gap-4 px-6 pt-4"><Field label="Customer terms">{id => <Textarea id={id} value={terms} onChange={e => setTerms(e.target.value)} />}</Field><Field label="Internal notes · admin only">{id => <Textarea id={id} value={internalNotes} onChange={e => setInternalNotes(e.target.value)} placeholder="Only visible to your team" />}</Field></div>
        <dl className="txt-small ml-auto grid w-full max-w-sm grid-cols-2 gap-2 px-6 py-5">{totals.map(([label, value]) => <React.Fragment key={label}><dt className="text-ui-fg-subtle">{label}</dt><dd className="text-right">{value}</dd></React.Fragment>)}<dt className="txt-medium-plus border-t border-ui-border-base pt-2">Quotation total</dt><dd className="txt-medium-plus border-t border-ui-border-base pt-2 text-right">{money(total)}</dd><dt className="text-ui-fg-subtle">Advance · {advancePercent}%</dt><dd className="text-right">{money(advance)}</dd><dt className="text-ui-fg-subtle">Remaining</dt><dd className="text-right">{money(total - advance)}</dd></dl>
      </Container>
    </div></FocusModal.Body>
    <FocusModal.Footer><Button variant="secondary" onClick={() => save("Quotation draft")}>Save quotation draft</Button><Button disabled={!items.length || items.some(i => !Number(prices[i.sku]))} onClick={() => save("Quotation sent")}>Mark quotation sent <ArrowUpRightMini /></Button></FocusModal.Footer>
  </FocusModal.Content></FocusModal>
}

export function CreateModal({ section, onClose, onSave }: { section: Section; onClose: () => void; onSave: (data: { name: string; description: string; sku: string; category: string; price: string; priceDisplay: string }) => void }) {
  const isProduct = section === "Products"
  const categories = loadCategories()
  const [name,setName]=useState("")
  const [description,setDescription]=useState("")
  const [sku,setSku]=useState("")
  const [category,setCategory]=useState("")
  const [price,setPrice]=useState("")
  const [priceDisplay,setPriceDisplay]=useState("Visible price")
  const submit=(e:React.FormEvent)=>{e.preventDefault();onSave({name,description,sku,category,price,priceDisplay})}
  return <Drawer open onOpenChange={open => { if (!open) onClose() }}><Drawer.Content className="z-50" overlayProps={{ className: "z-40" }} aria-describedby={undefined}><form className="flex flex-1 flex-col overflow-hidden" onSubmit={submit}>
    <Drawer.Header><Drawer.Title>{isProduct ? "Add a product" : "New category"}</Drawer.Title></Drawer.Header>
    <Drawer.Body className="flex flex-1 flex-col gap-y-4 overflow-y-auto">
      <Field label={isProduct ? "Product name" : "Category name"}>{id => <Input id={id} required value={name} onChange={e => setName(e.target.value)} placeholder={isProduct ? "e.g. The Rose Garden Mandap" : "e.g. Floral Installations"} />}</Field>
      {isProduct && <>
        <Field label="Short description">{id => <Input id={id} required value={description} onChange={e => setDescription(e.target.value)} placeholder="A few words about this piece" />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="SKU">{id => <Input id={id} required value={sku} onChange={e => setSku(e.target.value)} placeholder="e.g. MD-024" />}</Field>
          <Field label="Category">{id => <Select name="category" required value={category} onValueChange={setCategory}><Select.Trigger id={id}><Select.Value placeholder="Select category" /></Select.Trigger><Select.Content className="z-[60]">{categories.map(c => <Select.Item key={c.name} value={c.name}>{c.name}</Select.Item>)}</Select.Content></Select>}</Field>
          <Field label="Price (INR)">{id => <Input id={id} type="number" min="0" required={priceDisplay === "Visible price"} value={price} onChange={e => setPrice(e.target.value)} placeholder="0.00" />}</Field>
          <Field label="Price display">{id => <Select value={priceDisplay} onValueChange={setPriceDisplay}><Select.Trigger id={id}><Select.Value /></Select.Trigger><Select.Content className="z-[60]"><Select.Item value="Visible price">Visible price</Select.Item><Select.Item value="Request a quote">Request a quote</Select.Item></Select.Content></Select>}</Field>
        </div>
      </>}
      <div className="flex flex-col items-center gap-y-1 rounded-lg border border-dashed border-ui-border-strong bg-ui-bg-subtle p-6 text-ui-fg-subtle"><Plus /><Text size="small" weight="plus">Image upload next</Text><Text size="xsmall">Image storage isn’t connected yet</Text></div>
    </Drawer.Body>
    <Drawer.Footer><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit">{isProduct ? "Save product" : "Create category"}</Button></Drawer.Footer>
  </form></Drawer.Content></Drawer>
}
