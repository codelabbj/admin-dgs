"use client"

import React, { useCallback, useEffect, useState } from "react"
import { Coins, Loader2 } from "lucide-react"
import { smartFetch } from "@/utils/auth"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { useToast } from "@/hooks/use-toast"

const BASE = `${process.env.NEXT_PUBLIC_BASE_URL}/api/v2/admin`
const MAX_BYTES = 300 * 1024

interface CatalogRow {
  uid: string
  provider: string
  coin: string
  network: string
  network_label: string
  deposit_enabled: boolean
  payout_enabled: boolean
  payout_possible: boolean
  coin_image: string
  network_image: string
}

async function api(path: string, method = "GET", body?: unknown) {
  const res = await smartFetch(`${BASE}/${path}`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new Error(data?.error || data?.detail || data?.message || `Erreur ${res.status}`)
  return data
}

function readFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error("Lecture du fichier impossible"))
    reader.readAsDataURL(file)
  })
}

function Icon({ src, label }: { src: string; label: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (src) return <img src={src} alt={label} className="h-8 w-8 rounded-full object-contain" />
  return (
    <span className="flex h-8 w-8 items-center justify-center rounded-full bg-muted text-muted-foreground">
      <Coins className="h-4 w-4" />
    </span>
  )
}

/** Monnaies et réseaux crypto : activation et images utilisées par les applications (Qora…). */
export function CryptoCatalogCard() {
  const { toast } = useToast()
  const [rows, setRows] = useState<CatalogRow[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState("")

  const load = useCallback(async () => {
    try {
      setRows((await api("crypto-catalog/")).results)
    } catch (e) {
      toast({ title: "Erreur", description: e instanceof Error ? e.message : "Chargement impossible", variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    load()
  }, [load])

  const run = async (key: string, action: () => Promise<unknown>) => {
    setBusy(key)
    try {
      await action()
      await load()
    } catch (e) {
      toast({ title: "Erreur", description: e instanceof Error ? e.message : "Action impossible", variant: "destructive" })
    } finally {
      setBusy("")
    }
  }

  const toggle = (row: CatalogRow, field: "deposit_enabled" | "payout_enabled", value: boolean) =>
    run(row.uid, () => api(`crypto-catalog/${row.uid}/`, "PATCH", { [field]: value }))

  const upload = (kind: "coin" | "network", code: string, file: File) =>
    run(`${kind}:${code}`, async () => {
      if (file.size > MAX_BYTES) throw new Error("Image de 300 Ko maximum.")
      await api(`crypto-icons/${kind}/${code}/`, "POST", { image: await readFile(file) })
    })

  const images = [
    ...Array.from(new Map(rows.map((r) => [r.coin, { kind: "coin" as const, code: r.coin, label: r.coin, src: r.coin_image }])).values()),
    ...Array.from(
      new Map(rows.map((r) => [r.network, { kind: "network" as const, code: r.network, label: r.network_label, src: r.network_image }])).values(),
    ),
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Cryptomonnaies et réseaux</CardTitle>
        <CardDescription>
          Choisissez ce qui est proposé aux applications et l&apos;image affichée. Les changements sont visibles en 5 minutes au plus.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {loading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {images.map((img) => {
                const key = `${img.kind}:${img.code}`
                return (
                  <div key={key} className="flex items-center gap-3 rounded-lg border p-3">
                    <Icon src={img.src} label={img.label} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{img.label}</p>
                      <p className="text-xs text-muted-foreground">{img.kind === "coin" ? "Monnaie" : "Réseau"}</p>
                    </div>
                    {busy === key ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <div className="flex flex-col items-end gap-1">
                        <label className="cursor-pointer text-xs font-medium text-primary">
                          {img.src ? "Changer" : "Ajouter"}
                          <input
                            type="file"
                            accept="image/png,image/jpeg,image/webp"
                            className="sr-only"
                            onChange={(e) => {
                              const file = e.target.files?.[0]
                              e.target.value = ""
                              if (file) upload(img.kind, img.code, file)
                            }}
                          />
                        </label>
                        {img.src && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-auto p-0 text-xs text-red-600"
                            onClick={() => run(key, () => api(`crypto-icons/${img.kind}/${img.code}/`, "POST", { image: "" }))}
                          >
                            Retirer
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Prestataire</TableHead>
                  <TableHead>Monnaie</TableHead>
                  <TableHead>Réseau</TableHead>
                  <TableHead>Dépôt</TableHead>
                  <TableHead>Envoi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.uid}>
                    <TableCell><Badge variant="outline">{row.provider === "maplerad" ? "Maplerad" : "PAL"}</Badge></TableCell>
                    <TableCell><span className="flex items-center gap-2"><Icon src={row.coin_image} label={row.coin} />{row.coin}</span></TableCell>
                    <TableCell><span className="flex items-center gap-2"><Icon src={row.network_image} label={row.network_label} />{row.network_label}</span></TableCell>
                    <TableCell>
                      <Switch aria-label="Dépôt" checked={row.deposit_enabled} disabled={busy === row.uid} onCheckedChange={(v) => toggle(row, "deposit_enabled", v)} />
                    </TableCell>
                    <TableCell>
                      {row.payout_possible ? (
                        <Switch aria-label="Envoi" checked={row.payout_enabled} disabled={busy === row.uid} onCheckedChange={(v) => toggle(row, "payout_enabled", v)} />
                      ) : (
                        <span className="text-xs text-muted-foreground">Non proposé par le prestataire</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </CardContent>
    </Card>
  )
}
