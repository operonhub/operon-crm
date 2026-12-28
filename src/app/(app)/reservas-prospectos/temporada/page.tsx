import Link from "next/link"
import { redirect } from "next/navigation"
import { AuthorizationError, requireMember } from "@/lib/auth"
import { placeLabel, SEASON_LABELS, type Season, type SeasonPanel } from "@/lib/reservas-inbox"
import { conversion } from "@/lib/reservas-sales"
import { cn } from "@/lib/utils"
import { PageHeader } from "@/components/page-header"
import { EmptyState } from "@/components/shell/empty-state"
import { ReservasNav } from "@/components/reservas/reservas-nav"
import { SeasonBadge } from "@/components/reservas/season-badge"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
const SEASONS: Season[] = ["alta", "media", "sin_zona", "baja"]

function rate(responded: number, contacted: number) {
  const value = conversion(responded, contacted)
  return value === null ? "—" : `${value.toLocaleString("es-AR", { maximumFractionDigits: 1 })}%`
}

function PeakMonths({ months, current }: { months: number[]; current: number }) {
  return <span className="inline-flex gap-0.5" role="img" aria-label={`Alta en ${months.map(month => MONTHS[month - 1]).join(", ")}`}>
    {MONTHS.map((name, index) => <span key={name} title={name} className={cn("flex size-5 items-center justify-center rounded text-xs uppercase",
      months.includes(index + 1) ? "bg-warning/50 font-semibold" : "text-muted-foreground/60", index + 1 === current && "ring-1 ring-foreground")}>{name[0]}</span>)}
  </span>
}

export default async function ReservasSeasonPage() {
  let member
  try { member = await requireMember() } catch (error) {
    if (error instanceof AuthorizationError && error.status === 401) redirect("/login")
    return <div className="p-6"><EmptyState title="Acceso restringido" description="Esta sección requiere una cuenta del equipo de Operon." /></div>
  }
  const { data, error } = await member.supabase.rpc("get_reservas_season_panel")
  const panel = error || !data ? null : data as unknown as SeasonPanel
  if (!panel) return <><PageHeader title="Temporada" eyebrow="Operon Reservas" />
    <div className="space-y-4 p-4 sm:p-6"><ReservasNav active="temporada" /><EmptyState title="No pudimos cargar las temporadas" description="Los datos no están disponibles en este momento."
      action={<Button nativeButton={false} render={<Link href="/reservas-prospectos/temporada" />}>Volver a intentar</Button>} /></div></>
  const totals = new Map(panel.seasons.map(item => [item.season, item]))
  const month = MONTHS[panel.month - 1]
  const missing = panel.destinations.filter(item => item.season === "alta" && item.available === 0)
  return <>
    <PageHeader title="Temporada" eyebrow="Operon Reservas" description={`A quién conviene escribirle ahora, según la temporada de ${month} en cada destino.`} />
    <div className="space-y-6 p-4 sm:p-6">
      <ReservasNav active="temporada" />
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border lg:grid-cols-4">
        {SEASONS.map(season => {
          const item = totals.get(season) ?? { available: 0, contacted: 0, responded: 0 }
          return <div key={season} className="bg-card p-4">
            <dt><SeasonBadge season={season} /></dt>
            <dd className="mt-3 font-heading text-3xl font-semibold tabular-nums">{item.available}</dd>
            <dd className="text-sm">sin contactar</dd>
            <dd className="mt-2 text-xs text-muted-foreground">{item.contacted === 0 ? "Todavía sin contactos" : `Respondió el ${rate(item.responded, item.contacted)} · ${item.responded} de ${item.contacted}`}</dd>
          </div>
        })}
      </dl>
      <section aria-labelledby="season-next" className="space-y-3">
        <div><h2 id="season-next" className="font-heading font-semibold">Próximos a contactar</h2>
          <p className="text-sm text-muted-foreground">Primero temporada alta y celulares. Sólo alojamientos sin ningún mensaje registrado en el CRM.</p></div>
        {panel.next.length === 0 ? <EmptyState size="sm" title="No quedan alojamientos sin contactar" description="Hay que sumar prospectos nuevos a la base." />
          : <ol className="grid max-h-96 grid-cols-1 overflow-y-auto rounded-xl border bg-card sm:grid-cols-2">
            {panel.next.map(item => <li key={item.prospect_id} className="flex items-center justify-between gap-3 border-b px-4 py-3">
              <div className="min-w-0"><Link href={`/leads/${item.lead_id}`} className="block truncate font-medium hover:underline">{item.name}</Link>
                <p className="truncate text-xs text-muted-foreground">{placeLabel(item)} · {item.is_mobile ? "celular" : "sin confirmar celular"}</p></div>
              <SeasonBadge season={item.season} />
            </li>)}
          </ol>}
      </section>
      <section aria-labelledby="season-destinations" className="space-y-3">
        <div><h2 id="season-destinations" className="font-heading font-semibold">Cobertura por destino</h2>
          {missing.length > 0 && <p className="text-sm">En temporada alta y sin nadie para contactar: {missing.map(item => item.name).join(", ")}.</p>}</div>
        <div className="rounded-xl border bg-card"><Table>
          <TableHeader><TableRow><TableHead>Destino</TableHead><TableHead>Temporada</TableHead><TableHead>Meses de alta</TableHead>
            <TableHead className="text-right">Sin contactar</TableHead><TableHead className="text-right">En la base</TableHead><TableHead className="text-right">Respuesta</TableHead></TableRow></TableHeader>
          <TableBody>{panel.destinations.map(item => <TableRow key={item.id}>
            <TableCell><p className="font-medium">{item.name}</p><p className="text-xs text-muted-foreground">{item.region} · {item.province}</p></TableCell>
            <TableCell>{SEASON_LABELS[item.season].replace("Temporada ", "").replace(/^./, letter => letter.toUpperCase())}</TableCell>
            <TableCell><PeakMonths months={item.peak_months} current={panel.month} /></TableCell>
            <TableCell className="text-right font-medium tabular-nums">{item.available}</TableCell>
            <TableCell className="text-right tabular-nums">{item.total}{item.estimated > 0 && <p className="text-xs text-muted-foreground">{item.estimated} por teléfono</p>}</TableCell>
            <TableCell className="text-right tabular-nums">{rate(item.responded, item.contacted)}</TableCell>
          </TableRow>)}</TableBody>
        </Table></div>
      </section>
    </div>
  </>
}
