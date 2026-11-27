"use client"

import { useEffect, useRef, useState } from "react"
import { Check, ChevronsUpDown, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { smartFetch } from "@/utils/auth"
import { cn } from "@/lib/utils"

export interface CustomerOption {
  customer_id: string
  grpc_info?: {
    email?: string
    entreprise_name?: string
    phone?: string
    first_name?: string
    last_name?: string
  }
}

export function customerLabel(c: CustomerOption | null | undefined): string {
  if (!c) return ""
  const info = c.grpc_info
  const full = `${info?.first_name || ""} ${info?.last_name || ""}`.trim()
  return info?.entreprise_name?.trim() || full || info?.email?.trim() || `Client ${c.customer_id.slice(0, 8)}`
}

function customerSub(c: CustomerOption): string {
  const info = c.grpc_info
  return [info?.email, info?.phone].filter(Boolean).join(" · ")
}

/** Liste déroulante de partenaires avec recherche (entreprise, nom, e-mail, téléphone). */
export function CustomerPicker({
  value,
  onChange,
  exclude = [],
  placeholder = "Choisir un client…",
}: {
  value: CustomerOption | null
  onChange: (c: CustomerOption | null) => void
  exclude?: string[]
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [options, setOptions] = useState<CustomerOption[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const reqId = useRef(0)

  useEffect(() => {
    if (!open) return
    const id = ++reqId.current
    const t = setTimeout(async () => {
      setLoading(true)
      setError("")
      try {
        const params = new URLSearchParams({ page: "1", page_size: "20" })
        if (query.trim()) params.append("search", query.trim())
        const res = await smartFetch(`${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/admin/customers-config/?${params}`)
        const data = await res.json().catch(() => ({}))
        if (!res.ok) throw new Error(data?.detail || data?.error || `Erreur ${res.status}`)
        const rows: CustomerOption[] = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : []
        if (id === reqId.current) setOptions(rows)
      } catch (e) {
        if (id === reqId.current) setError(e instanceof Error ? e.message : "Recherche impossible")
      } finally {
        if (id === reqId.current) setLoading(false)
      }
    }, 300)
    return () => clearTimeout(t)
  }, [query, open])

  const visible = options.filter((o) => !exclude.includes(o.customer_id))

  return (
    <Popover open={open} onOpenChange={setOpen} modal>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" aria-expanded={open} className="w-full justify-between font-normal">
          <span className={cn("truncate", !value && "text-muted-foreground")}>
            {value ? customerLabel(value) : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[--radix-popover-trigger-width] min-w-[280px] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput placeholder="Entreprise, nom, e-mail, téléphone…" value={query} onValueChange={setQuery} />
          <CommandList>
            {loading && (
              <div className="flex items-center justify-center gap-2 py-6 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" />Recherche…
              </div>
            )}
            {!loading && error && <div className="px-3 py-6 text-center text-sm text-red-600">{error}</div>}
            {!loading && !error && <CommandEmpty>Aucun client trouvé.</CommandEmpty>}
            {!loading && !error && visible.length > 0 && (
              <CommandGroup>
                {visible.map((c) => (
                  <CommandItem
                    key={c.customer_id}
                    value={c.customer_id}
                    onSelect={() => {
                      onChange(c)
                      setOpen(false)
                    }}
                  >
                    <Check className={cn("mr-2 h-4 w-4", value?.customer_id === c.customer_id ? "opacity-100" : "opacity-0")} />
                    <div className="min-w-0">
                      <p className="truncate text-sm">{customerLabel(c)}</p>
                      {customerSub(c) && <p className="truncate text-xs text-muted-foreground">{customerSub(c)}</p>}
                    </div>
                  </CommandItem>
                ))}
              </CommandGroup>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
