"use client"

import * as React from "react"

import Link from "next/link"

import { AccountMovementDialog, type MovementValues } from "@/components/account-movement-dialog"
import { useRole } from "@/components/house-provider"
import { Button } from "@/components/ui/button"

import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { receivePayment, registerPayout } from "@/lib/data/account-actions"
import type { DebtRow } from "@/lib/data/debts"
import { completePlayerNames } from "@/lib/data/player-actions"
import { writeSucceeded } from "@/lib/write-feedback"
import { signedMoney } from "@/lib/round-draft/balance"
import { sortPlayersByName } from "@/lib/round-draft/selectors"
import { finishMovementToast, startMovementToast } from "@/lib/movement-toast"
import { formatMoney } from "@/lib/rounds"
import { cn } from "@/lib/utils"

type Group = {
  key: string
  title: string
  description: string
  match: (row: DebtRow) => boolean
}

// The same statuses as /players and "Iniciar jornada" (lib/accounts.ts).
const GROUPS: Group[] = [
  {
    key: "owes",
    title: "En contra",
    description: "Tienen puntos en contra.",
    match: (r) => r.balance < 0,
  },
  {
    key: "pending_payout",
    title: "Pendiente de entrega",
    description: "Puntos a favor; no se pudieron entregar todavía.",
    match: (r) => r.balance > 0 && r.status === "pending_payout",
  },
  {
    key: "undecided",
    title: "Por definir",
    description: "Tienen puntos a favor y nadie decidió qué hacer con él.",
    match: (r) => r.balance > 0 && r.status !== "pending_payout" && r.status !== "play",
  },
  {
    key: "play",
    title: "Para jugar",
    description: "Dejaron sus puntos a favor para seguir jugando.",
    match: (r) => r.balance > 0 && r.status === "play",
  },
]

function DebtLine({ row, onSettle }: { row: DebtRow; onSettle?: (row: DebtRow) => void }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 border-b bg-neutral-50 px-4 py-2.5 last:border-b-0">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="font-medium">
          {row.name}
          {row.inGame && <span className="ml-2 text-xs text-muted-foreground">(en jornada)</span>}
        </span>
        <span className="text-xs text-muted-foreground">
          {row.note && <span>{row.note} · </span>}
          {row.lastGameSession ? (
            <Link
              href={`/reports/games/${row.lastGameSession.id}`}
              className="inline-block py-1.5 underline-offset-4 hover:underline"
            >
              última jornada #{row.lastGameSession.number}
            </Link>
          ) : (
            "fuera de jornada"
          )}
        </span>
      </div>
      <div className="flex items-center gap-3">
        <span
          className={cn(
            "font-semibold tabular-nums",
            row.balance < 0 ? "text-destructive" : "text-success"
          )}
        >
          {signedMoney(row.balance)}
        </span>
        {onSettle && (
          <Button size="sm" onClick={() => onSettle(row)}>
            Liquidar
          </Button>
        )}
      </div>
    </li>
  )
}

// Reportes → Deudas: pending balances today, grouped like the settlement.
export function DebtsReport({ rows }: { rows: DebtRow[] }) {
  const isAdmin = useRole() === "admin"
  const [settling, setSettling] = React.useState<DebtRow | null>(null)
  const owed = rows.filter((r) => r.balance < 0).reduce((sum, r) => sum - r.balance, 0)
  const owing = rows.filter((r) => r.balance > 0).reduce((sum, r) => sum + r.balance, 0)

  // Liquidar: a debt is collected ("in"), points in favor are paid ("out").
  async function handleMovement({ missingNames, ...values }: MovementValues): Promise<boolean> {
    if (!settling) return false
    if (
      missingNames &&
      !writeSucceeded(await completePlayerNames({ playerId: settling.playerId, ...missingNames }))
    )
      return false
    const input = { playerId: settling.playerId, ...values }
    const detail = `${settling.name} · ${formatMoney(values.amount)}`
    const toastForMove = startMovementToast(
      settling.balance < 0 ? "Sumando puntos…" : "Restando puntos…"
    )
    return settling.balance < 0
      ? finishMovementToast(toastForMove, await receivePayment(input), "Puntos recibidos", detail)
      : finishMovementToast(toastForMove, await registerPayout(input), "Puntos restados", detail)
  }

  return (
    <div className="flex flex-col gap-4 px-4 lg:px-6">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardDescription>En contra</CardDescription>
            <CardTitle className="text-2xl text-destructive tabular-nums">{formatMoney(owed)}</CardTitle>
          </CardHeader>
        </Card>
        <Card>
          <CardHeader>
            <CardDescription>Con puntos a favor</CardDescription>
            <CardTitle className="text-2xl text-success tabular-nums">{formatMoney(owing)}</CardTitle>
          </CardHeader>
        </Card>
      </div>

      {rows.length === 0 && (
        <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
          Nadie tiene puntos pendientes.
        </p>
      )}

      {GROUPS.map((group) => {
        const groupRows = sortPlayersByName(rows.filter(group.match))
        if (groupRows.length === 0) return null
        return (
          <section key={group.key} className="flex flex-col gap-2">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-medium">
                  {group.title} · {groupRows.length}
                </h2>
                <p className="text-sm text-muted-foreground">{group.description}</p>
              </div>
            </div>
            <ul className="overflow-hidden rounded-xl border">
              {groupRows.map((row) => (
                <DebtLine key={row.playerId} row={row} onSettle={isAdmin ? setSettling : undefined} />
              ))}
            </ul>
          </section>
        )
      })}

      {settling && (
        <AccountMovementDialog
          open
          onOpenChange={(open) => !open && setSettling(null)}
          direction={settling.balance < 0 ? "in" : "out"}
          player={{
            id: settling.playerId,
            name: settling.name,
            nickname: settling.nickname,
            balance: settling.balance,
          }}
          onConfirm={handleMovement}
        />
      )}
    </div>
  )
}
