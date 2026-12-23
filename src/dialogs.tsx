import React, { useEffect, useRef, useState } from "react"
import { Badge, Button, Drawer, FocusModal, Heading, Input, Select, Table, Text, Textarea, clx } from "@medusajs/ui"
import { ArrowUpRightMini, Photo } from "@medusajs/icons"
import { eventDay, money, type Category, type Product, type ProductInput, type Quote, type QuoteInput, type Request } from "./data"
import { MAX_PICTURE_BYTES, preparePicture, toBase64 } from "./picture"
import { Field, Section, Status, TableScroll, space } from "./ui"

const defaultTerms = "A 30% advance confirms your booking. Final details and timings will be confirmed with our studio team."

export function RequestDetails({ request, quote, onClose, onUpdateStatus, onSaveQuotation }: { request: Request; quote?: Quote; onClose: () => void; onUpdateStatus: (status: string) => void; onSaveQuotation: (quote: QuoteInput) => Promise<boolean> }) {
  const items = request.items
  // Start from the saved quotation if there is one, otherwise from catalog prices.
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(items.map((item, index) => [item.id, String(quote?.items[index]?.unitPrice || item.catalogPrice || "")])))
  const [charge, setCharge] = useState(String(quote?.charge ?? 0))
  const [discount, setDiscount] = useState(String(quote?.discount ?? 0))
  const [tax, setTax] = useState(String(quote?.tax ?? 0))
  const [advancePercent, setAdvancePercent] = useState(String(quote?.advancePercent ?? 30))
  const [validity, setValidity] = useState(quote?.validity ?? "")
  const [terms, setTerms] = useState(quote?.terms ?? defaultTerms)
  const [internalNotes, setInternalNotes] = useState(quote?.internalNotes ?? "")
  const [saving, setSaving] = useState(false)
  const subtotal = items.reduce((sum, item) => sum + (Number(prices[item.id]) || 0) * item.quantity, 0)
  const discountAmount = subtotal * (Number(discount) || 0) / 100
  const taxAmount = (subtotal - discountAmount + (Number(charge) || 0)) * (Number(tax) || 0) / 100
  const total = subtotal - discountAmount + (Number(charge) || 0) + taxAmount
  const save = async (status: QuoteInput["status"]) => {
    setSaving(true)
    const saved = await onSaveQuotation({
      requestId: request.id, prices: Object.fromEntries(items.map(item => [item.id, Number(prices[item.id]) || 0])), charge: Number(charge) || 0, discount: Number(discount) || 0,
      tax: Number(tax) || 0, advancePercent: Number(advancePercent) || 0, validity, terms, internalNotes, status,
    })
    setSaving(false)
    if (saved) onClose() // keep the builder open if saving failed, so nothing typed is lost
  }
  const advance = Math.round(total * (Number(advancePercent) || 0) / 100)
  const details = [["Phone", request.phone || "Not provided"], ["Email", request.email || "Not provided"], ["Venue / city", request.venue || "Not provided"], ["Customer notes", request.notes || "No additional notes"]]
  const adjustments = [
    { label: "Additional charges", type: "number", max: undefined, value: charge, set: setCharge },
    { label: "Discount (%)", type: "number", max: 100, value: discount, set: setDiscount },
    { label: "Tax (%)", type: "number", max: undefined, value: tax, set: setTax },
    { label: "Advance (%)", type: "number", max: 100, value: advancePercent, set: setAdvancePercent },
    { label: "Valid until", type: "date", max: undefined, value: validity, set: setValidity },
  ]
  const totals = [["Subtotal", money(subtotal)], ["Additional charges", money(Number(charge) || 0)], [`Discount · ${discount}%`, `− ${money(discountAmount)}`], [`Tax · ${tax}%`, money(taxAmount)]]
  return <FocusModal open onOpenChange={open => { if (!open) onClose() }}><FocusModal.Content className="z-50" overlayProps={{ className: "z-40" }}>
    <FocusModal.Header className={space.gutter}><Text size="small" className="text-ui-fg-subtle">Customer request · {request.id}</Text></FocusModal.Header>
    <FocusModal.Body className="flex-1 overflow-y-auto"><div className={clx("mx-auto flex w-full max-w-3xl flex-col py-4", space.gutter, space.cards)}>
      <div className="flex flex-col gap-y-0.5"><FocusModal.Title asChild><Heading level="h1">{request.name}</Heading></FocusModal.Title><FocusModal.Description className="txt-small text-ui-fg-subtle">{request.event} · {eventDay(request.eventDate)}</FocusModal.Description></div>
      <div className={clx("grid md:grid-cols-2", space.cards)}>
        <Section title="Customer details"><dl className={clx("txt-small grid grid-cols-[110px_1fr] gap-x-3 gap-y-1", space.row)}>{details.map(([label, value]) => <React.Fragment key={label}><dt className="text-ui-fg-subtle">{label}</dt><dd className="break-words">{value}</dd></React.Fragment>)}</dl></Section>
        <Section title="Request status" actions={<Status value={request.status} />}><div className={clx("flex flex-col gap-y-3", space.row)}><Text size="small" className="text-ui-fg-subtle">Received {new Date(request.submittedAt).toLocaleString()}</Text><div className="flex flex-wrap gap-2"><Button size="small" variant="secondary" onClick={() => onUpdateStatus("Under review")}>Mark under review</Button><Button size="small" variant="danger" onClick={() => onUpdateStatus("Cancelled")}>Cancel request</Button></div></div></Section>
      </div>
      <Section title="Quotation builder" description={`${items.length} requested ${items.length === 1 ? "item" : "items"} · Price each piece to prepare a proposal`} actions={<Badge size="small">{quote?.id ?? "New"}</Badge>}>
        <TableScroll><Table><Table.Header><Table.Row><Table.HeaderCell>Requested piece</Table.HeaderCell><Table.HeaderCell>Qty</Table.HeaderCell><Table.HeaderCell>Unit price (₹)</Table.HeaderCell><Table.HeaderCell className="text-right">Line total</Table.HeaderCell></Table.Row></Table.Header><Table.Body>{items.map(item => <Table.Row key={item.id}><Table.Cell className="!py-1.5"><Text size="small" weight="plus" className="text-ui-fg-base">{item.name}</Text><Text size="xsmall">{[item.category, item.sku].filter(Boolean).join(" · ")}</Text></Table.Cell><Table.Cell>{item.quantity}</Table.Cell><Table.Cell><Input type="number" size="small" min="0" className="w-28" aria-label={`Unit price for ${item.name}`} value={prices[item.id] ?? ""} onChange={e => setPrices(current => ({ ...current, [item.id]: e.target.value }))} placeholder="Set price" /></Table.Cell><Table.Cell className="text-right text-ui-fg-base">{money((Number(prices[item.id]) || 0) * item.quantity)}</Table.Cell></Table.Row>)}</Table.Body></Table></TableScroll>
        <div className={clx("flex flex-col", space.row, space.fields)}><div className={clx("grid grid-cols-2 md:grid-cols-5 max-md:[&>:last-child]:col-span-2", space.fields)}>{adjustments.map(({ label, type, max, value, set }) => <Field key={label} label={label}>{id => <Input id={id} type={type} size="small" min={type === "number" ? 0 : undefined} max={max} value={value} onChange={e => set(e.target.value)} />}</Field>)}</div>
        <Field label="Customer terms">{id => <Textarea id={id} rows={2} value={terms} onChange={e => setTerms(e.target.value)} />}</Field><Field label="Internal notes · admin only">{id => <Textarea id={id} rows={2} value={internalNotes} onChange={e => setInternalNotes(e.target.value)} placeholder="Only visible to your team" />}</Field></div>
        <div className={space.row}><dl className="txt-small ml-auto grid w-full max-w-sm grid-cols-2 gap-y-1">{totals.map(([label, value]) => <React.Fragment key={label}><dt className="text-ui-fg-subtle">{label}</dt><dd className="text-right">{value}</dd></React.Fragment>)}<dt className="txt-medium-plus border-t border-ui-border-base pt-2">Quotation total</dt><dd className="txt-medium-plus border-t border-ui-border-base pt-2 text-right">{money(total)}</dd><dt className="text-ui-fg-subtle">Advance · {advancePercent}%</dt><dd className="text-right">{money(advance)}</dd><dt className="text-ui-fg-subtle">Remaining</dt><dd className="text-right">{money(total - advance)}</dd></dl></div>
      </Section>
    </div></FocusModal.Body>
    <FocusModal.Footer className={space.row}><Button variant="secondary" disabled={saving} onClick={() => void save("Quotation draft")}>Save draft</Button><Button disabled={saving || items.some(i => !Number(prices[i.id]))} onClick={() => void save("Quotation sent")}>Mark as sent <ArrowUpRightMini /></Button></FocusModal.Footer>
  </FocusModal.Content></FocusModal>
}

/** Shared layout for the small add and edit forms. The form stays open if saving fails. */
function FormDrawer({ title, submitLabel, onClose, onSubmit, children }: { title: string; submitLabel: string; onClose: () => void; onSubmit: () => Promise<boolean>; children: React.ReactNode }) {
  const [saving, setSaving] = useState(false)
  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaving(true)
    const saved = await onSubmit()
    setSaving(false)
    if (saved) onClose()
  }
  return <Drawer open onOpenChange={open => { if (!open) onClose() }}><Drawer.Content className={clx("z-50", space.drawer)} overlayProps={{ className: "z-40" }} aria-describedby={undefined}><form className="flex flex-1 flex-col overflow-hidden" onSubmit={submit}>
    <Drawer.Header><Drawer.Title>{title}</Drawer.Title></Drawer.Header>
    <Drawer.Body className={clx("flex flex-1 flex-col overflow-y-auto", space.gutter, space.fields)}>{children}</Drawer.Body>
    <Drawer.Footer className={space.row}><Button type="button" variant="secondary" onClick={onClose}>Cancel</Button><Button type="submit" isLoading={saving}>{submitLabel}</Button></Drawer.Footer>
  </form></Drawer.Content></Drawer>
}

export function CategoryForm({ onClose, onSave }: { onClose: () => void; onSave: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState("")
  return <FormDrawer title="New category" submitLabel="Create category" onClose={onClose} onSubmit={() => onSave(name)}><Field label="Category name">{id => <Input id={id} required maxLength={80} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. Floral Installations" />}</Field></FormDrawer>
}

const noCategory = "none" // Select can't hold an empty value

export function ProductForm({ product, categories, onClose, onSave }: { product?: Product; categories: Category[]; onClose: () => void; onSave: (product: ProductInput) => Promise<boolean> }) {
  const [name, setName] = useState(product?.name ?? "")
  const [description, setDescription] = useState(product?.description ?? "")
  const [price, setPrice] = useState(product?.price?.toString() ?? "")
  const [sku, setSku] = useState(product?.sku ?? "")
  const [category, setCategory] = useState(product?.category || noCategory)
  const [picture, setPicture] = useState<{ blob: Blob; url: string }>()
  const [pictureError, setPictureError] = useState("")
  const [preparing, setPreparing] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture.url) }, [picture])

  const choose = async (file?: File) => {
    if (!file) return
    setPreparing(true); setPictureError("")
    try { const blob = await preparePicture(file); setPicture({ blob, url: URL.createObjectURL(blob) }) } catch (error) { setPictureError((error as Error).message) }
    setPreparing(false)
  }
  const save = async () => {
    if (preparing) return false
    if (!picture && !product) { setPictureError("Please choose a picture."); return false }
    return onSave({ name, description, price: price === "" ? null : Number(price), sku, category: category === noCategory ? "" : category, state: product?.state ?? "Active", image: picture && await toBase64(picture.blob) })
  }
  const preview = picture?.url ?? product?.image
  return <FormDrawer title={product ? "Edit product" : "Add to catalog"} submitLabel={product ? "Save changes" : "Add to catalog"} onClose={onClose} onSubmit={save}>
    <Field label="Picture *">{id => <>
      <button type="button" aria-describedby={`${id}-help`} className="flex aspect-square w-32 flex-col items-center justify-center gap-y-2 overflow-hidden rounded-lg border border-dashed border-ui-border-strong bg-ui-bg-subtle text-ui-fg-subtle outline-hidden transition-fg hover:bg-ui-bg-subtle-hover focus-visible:shadow-borders-focus" onClick={() => fileInput.current?.click()}
        onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void choose(event.dataTransfer.files[0]) }}>
        {preview ? <img src={preview} alt="Selected product" className="size-full object-cover" /> : <><Photo /><Text size="small" weight="plus">{preparing ? "Preparing…" : "Choose a picture"}</Text></>}
      </button>
      <input ref={fileInput} id={id} type="file" accept="image/*" className="hidden" onChange={event => { void choose(event.target.files?.[0]); event.target.value = "" }} />
      <Text id={`${id}-help`} size="xsmall" className="text-ui-fg-subtle">{picture ? `Square, ${Math.ceil(picture.blob.size / 1024)} KB of ${MAX_PICTURE_BYTES / 1024} KB. Select it to change.` : "Any photo works. It’s cropped to a square and reduced to 128 KB or less for you."}</Text>
      {pictureError && <Text size="small" role="alert" className="text-ui-fg-error">{pictureError}</Text>}
    </>}</Field>
    <Field label="Name *">{id => <Input id={id} required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="e.g. The Rose Garden Mandap" />}</Field>
    <Field label="Description">{id => <Textarea id={id} maxLength={2000} value={description} onChange={event => setDescription(event.target.value)} placeholder="A few words about this piece" />}</Field>
    <Field label="Price (₹)">{id => <><Input id={id} type="number" min="1" max="10000000" step="0.01" value={price} onChange={event => setPrice(event.target.value)} placeholder="Leave empty for “Ask price”" /><Text size="xsmall" className="text-ui-fg-subtle">Without a price, customers see “Ask price” and can message you on WhatsApp.</Text></>}</Field>
    <div className={clx("grid grid-cols-2", space.fields)}>
      <Field label="Category">{id => <Select value={category} onValueChange={setCategory}><Select.Trigger id={id}><Select.Value /></Select.Trigger><Select.Content className="z-[60]"><Select.Item value={noCategory}>None</Select.Item>{categories.map(c => <Select.Item key={c.id} value={c.name}>{c.name}</Select.Item>)}</Select.Content></Select>}</Field>
      <Field label="SKU">{id => <Input id={id} maxLength={40} value={sku} onChange={event => setSku(event.target.value)} placeholder="e.g. MD-024" />}</Field>
    </div>
  </FormDrawer>
}
