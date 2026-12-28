import { Building2, MessageSquareReply, Sun } from "lucide-react"
import { UrlTabs } from "@/components/shell/url-tabs"

export function ReservasNav({ active, pending }: { active: "prospectos" | "respuestas" | "temporada"; pending?: number }) {
  return <UrlTabs id="reservas" active={active} tabs={[
    { value: "prospectos", label: "Prospectos", href: "/reservas-prospectos", icon: <Building2 className="size-4" aria-hidden="true" /> },
    { value: "respuestas", label: "Respuestas", href: "/reservas-prospectos/respuestas", icon: <MessageSquareReply className="size-4" aria-hidden="true" />, count: pending },
    { value: "temporada", label: "Temporada", href: "/reservas-prospectos/temporada", icon: <Sun className="size-4" aria-hidden="true" /> },
  ]} />
}
