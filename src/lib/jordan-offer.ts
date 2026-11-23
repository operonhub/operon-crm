export type OfferFieldName =
  | "name" | "audience" | "includes" | "excludes" | "price" | "setup" | "conditions" | "how_to_talk" | "handoff"

export type OfferForm = Record<OfferFieldName, string>

export const OFFER_FIELDS: { name: OfferFieldName; label: string; help: string; placeholder: string; rows: number; required?: boolean }[] = [
  { name: "name", label: "¿Cómo se llama lo que vendemos?", help: "El nombre que Jordan usa al hablar.", placeholder: "Operon Reservas", rows: 1, required: true },
  { name: "audience", label: "¿Para quién es?", help: "Qué tipo de alojamiento y de qué tamaño.", placeholder: "Cabañas y complejos chicos, de 1 a 10 unidades, que hoy atienden todo por WhatsApp.", rows: 2, required: true },
  { name: "includes", label: "¿Qué incluye?", help: "Lo que el cliente recibe. Escribilo como se lo contarías a alguien.", placeholder: "Calendario de disponibilidad, respuestas por WhatsApp, cobro de señas con Mercado Pago y sincronización con Booking y Airbnb.", rows: 4, required: true },
  { name: "excludes", label: "¿Qué NO incluye?", help: "Para que Jordan no prometa de más.", placeholder: "Facturación, limpieza, mantenimiento.", rows: 2 },
  { name: "price", label: "¿Cuánto cuesta?", help: "Precio, moneda y cada cuánto se paga. Si todavía no está definido, dejalo vacío.", placeholder: "USD 40 por mes por complejo.", rows: 2 },
  { name: "setup", label: "¿Hay un costo de arranque?", help: "Instalación, configuración o carga inicial.", placeholder: "Sin costo de instalación.", rows: 1 },
  { name: "conditions", label: "Condiciones", help: "Prueba gratis, permanencia, forma de pago, lo que haga falta aclarar.", placeholder: "Primer mes de prueba. Se puede cancelar cuando quiera.", rows: 3 },
  { name: "how_to_talk", label: "¿Cómo querés que Jordan hable del precio?", help: "Por ejemplo: decir el precio exacto, dar sólo un rango o invitar a una llamada.", placeholder: "Puede decir el precio exacto, pero primero que entienda cuántas unidades tiene.", rows: 2 },
  { name: "handoff", label: "¿Cuándo tiene que pasarte la conversación?", help: "Casos en los que Jordan no responde solo y los deriva a Santiago o Tomás.", placeholder: "Pedidos de descuento, más de 10 unidades, integraciones especiales.", rows: 2 },
]

export type JordanOffer = { id: string; version: string; status: "approved" | "draft"; approved_by: string; approved_at: string; name: string; summary: string; price: string; conditions: string }

export function buildOffer(values: OfferForm, approve: boolean, version: number, approver: string, now: Date): { error: string } | { offer: JordanOffer } {
  const missing = OFFER_FIELDS.filter(f => f.required && !values[f.name]).map(f => f.label)
  if (approve && missing.length) return { error: `Para aprobar falta completar: ${missing.join(" · ")}` }
  const lines = [
    `Para quién es: ${values.audience}`,
    `Incluye: ${values.includes}`,
    values.excludes && `No incluye: ${values.excludes}`,
    values.setup && `Costo de arranque: ${values.setup}`,
    values.how_to_talk && `Cómo hablar del precio: ${values.how_to_talk}`,
    values.handoff && `Derivar a Santiago o Tomás cuando: ${values.handoff}`,
  ].filter(Boolean)
  return {
    offer: {
      id: "operon-reservas", version: String(version), status: approve ? "approved" as const : "draft" as const,
      approved_by: approve ? approver : "", approved_at: approve ? now.toISOString() : "",
      name: values.name, summary: lines.join("\n"),
      price: values.price || "Sin precio definido: derivar a Santiago o Tomás",
      conditions: values.conditions,
    },
  }
}
