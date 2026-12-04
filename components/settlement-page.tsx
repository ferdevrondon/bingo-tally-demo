"use client"

import * as React from "react"
import Link from "next/link"
import { ArrowLeftIcon, CheckCircle2Icon, ChevronDownIcon, FileTextIcon, LockIcon } from "lucide-react"
import { toast } from "sonner"

import { AccountMovementDialog, type MovementValues } from "@/components/account-movement-dialog"
import { BalanceStatusDialog } from "@/components/balance-status-dialog"
import { useRole } from "@/components/house-provider"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import type { BalanceStatus } from "@/lib/accounts"
import {
  GAME_ACTION_ERROR_MESSAGES,
  type GameActionResult,
} from "@/lib/data/game-action-result"
import { completePlayerNames } from "@/lib/data/player-actions"
import {
  closeSettlement,
  settlementMark,
  settlementPayout,
  settlementReceive,
} from "@/lib/data/settlement-actions"
import { balanceLabel, signedMoney } from "@/lib/round-draft/balance"
import { finishMovementToast, startMovementToast } from "@/lib/movement-toast"
import { formatMoney } from "@/lib/rounds"
import {
  resolutionText,
  needsResolution,
  settlementGroup,
  shownBalance,
  type Settlement,
  type SettlementGroup,
  type SettlementPlayer,
} from "@/lib/settlement"
import { cn } from "@/lib/utils"
import { writeSucceeded } from "@/lib/write-feedback"

type OpenDialog =
  | { kind: "in" | "out"; player: SettlementPlayer }
  | { kind: "status"; player: SettlementPlayer; status: BalanceStatus }
  | null

const GROUP_TITLES: Record<SettlementGroup, string> = {
  collect: "Pendientes",
  pay: "A favor · decide qué pasa con sus puntos a favor",
  done: "Completados",
}

function succeeded(result: GameActionResult, message: string): boolean {
  if (result.ok) {
    toast.success(message)
    return true
  }
  if (result.error !== "session_replaced") toast.error(GAME_ACTION_ERROR_MESSAGES[result.error])
  return false
}

function SummaryCard({
  label,
  value,
  detail,
  tone,
}: {
  label: string
  value: string
  detail: string
  tone?: "danger" | "success"
}) {
  return (
    <div className="rounded-xl border bg-muted/30 p-3">
      <div className="text-xs tracking-wide text-muted-foreground uppercase">{label}</div>
      <div
        className={cn(
          "text-xl font-semibold tabular-nums",
          tone === "danger" && "text-destructive",
          tone === "success" && "text-success"
        )}
      >
        {value}
      </div>
      <div className="text-xs text-muted-foreground">{detail}</div>
    </div>
  )
}

function DetailItem({
  label,
  value,
  strong = false,
}: {
  label: string
  value: number
  strong?: boolean
}) {
  return (
    <div className={cn("flex justify-between gap-2", strong && "font-bold sm:col-span-2")}>
      <span className={strong ? undefined : "text-muted-foreground"}>{label}</span>
      <span className="tabular-nums">{signedMoney(value)}</span>
    </div>
  )
}

// /games/[id]/settlement: the task list of an ended game session (Phase 4d2).
// Players are grouped by what's left to do — collect, pay, done — and move to
// "Completados" once resolved. Closing keeps the record read-only.
export function SettlementPage({ settlement }: { settlement: Settlement }) {
  const isAdmin = useRole() === "admin"
  const isOpen = settlement.status === "open"
  const canAct = isAdmin && isOpen
  const [dialog, setDialog] = React.useState<OpenDialog>(null)
  const [expanded, setExpanded] = React.useState<Set<number>>(() => new Set())
  const [isCloseOpen, setIsCloseOpen] = React.useState(false)
  // One request per confirmation dialog: a double click closes once.
  const [closeRequestId, setCloseRequestId] = React.useState(() => crypto.randomUUID())
  const [isPending, startTransition] = React.useTransition()

  const groups: Record<SettlementGroup, SettlementPlayer[]> = { collect: [], pay: [], done: [] }
  for (const player of settlement.players) groups[settlementGroup(player)].push(player)

  // A player in debt is listed but never counts as pending: only the ones with
  // points in favor still need a decision (see `needsResolution`).
  const unresolved = settlement.players.filter(needsResolution).length
  const sum = (players: SettlementPlayer[]) =>
    players.reduce((total, p) => total + Math.abs(shownBalance(p, settlement.status)), 0)
  const pendingPayouts = settlement.players.filter((p) => p.resolution === "pending_payout")

  function toggle(playerId: number) {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(playerId)) next.delete(playerId)
      else next.add(playerId)
      return next
    })
  }

  async function handleMovement({
    missingNames,
    ...values
  }: MovementValues): Promise<boolean> {
    if (!dialog || dialog.kind === "status") return false
    // The name / nickname the player lacked goes to the player first.
    if (
      missingNames &&
      !writeSucceeded(
        await completePlayerNames({ playerId: dialog.player.playerId, ...missingNames })
      )
    )
      return false
    const input = { gameSessionId: settlement.gameSessionId, playerId: dialog.player.playerId, ...values }
    const detail = `${dialog.player.name} · ${formatMoney(values.amount)}`
    const toastForMove = startMovementToast(
      dialog.kind === "in" ? "Sumando puntos…" : "Restando puntos…"
    )
    return dialog.kind === "in"
      ? finishMovementToast(toastForMove, await settlementReceive(input), "Puntos sumados", detail)
      : finishMovementToast(toastForMove, await settlementPayout(input), "Puntos restados", detail)
  }

  async function handleStatus(status: BalanceStatus, note: string | null, requestId: string) {
    // "Queda debiendo" no longer exists: a debt is never pending.
    if (!dialog || dialog.kind !== "status" || status === "owes") return false
    return succeeded(
      await settlementMark({
        gameSessionId: settlement.gameSessionId,
        playerId: dialog.player.playerId,
        resolution: status,
        note,
        requestId,
      }),
      "Estado guardado"
    )
  }

  function markForPlay(player: SettlementPlayer) {
    startTransition(async () => {
      succeeded(
        await settlementMark({
          gameSessionId: settlement.gameSessionId,
          playerId: player.playerId,
          resolution: "play",
          note: null,
          requestId: crypto.randomUUID(),
        }),
        `${player.name} deja sus puntos para jugar`
      )
    })
  }

  function handleClose() {
    startTransition(async () => {
      if (
        succeeded(
          await closeSettlement({
            gameSessionId: settlement.gameSessionId,
            requestId: closeRequestId,
          }),
          "Liquidación cerrada"
        )
      )
        setIsCloseOpen(false)
    })
  }

  function actions(player: SettlementPlayer, group: SettlementGroup) {
    if (!canAct) return null
    const balance = player.currentBalance
    return (
      <div className="flex flex-wrap gap-2">
        {balance < 0 && (
          <Button size="sm" onClick={() => setDialog({ kind: "in", player })}>
            Liquidar
          </Button>
        )}
        {balance > 0 && (
          <Button size="sm" onClick={() => setDialog({ kind: "out", player })}>
            Liquidar
          </Button>
        )}
        {group === "pay" && (
          <>
            <Button size="sm" variant="outline" loading={isPending} onClick={() => markForPlay(player)}>
              Para jugar
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={() => setDialog({ kind: "status", player, status: "pending_payout" })}
            >
              Pendiente
            </Button>
          </>
        )}
      </div>
    )
  }

  function row(player: SettlementPlayer, group: SettlementGroup) {
    const balance = shownBalance(player, settlement.status)
    const isExpanded = expanded.has(player.playerId)
    return (
      <li
        key={player.playerId}
        className={cn(
          "flex flex-col gap-2 border-b bg-neutral-50 px-4 py-2.5 last:border-b-0",
          group === "done" && "animate-in fade-in slide-in-from-top-2 duration-300"
        )}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-2">
              {group === "done" && (
                <CheckCircle2Icon className="size-4 text-success" aria-hidden="true" />
              )}
              <span className="font-medium">{player.name}</span>
              {player.inGame && <Badge variant="secondary">En jornada</Badge>}
              <span
                className={cn(
                  "font-semibold tabular-nums",
                  balance < 0 ? "text-destructive" : balance > 0 ? "text-success" : "text-muted-foreground"
                )}
              >
                {balanceLabel(balance)}
              </span>
            </div>
            {group === "done" && (
              <span className="text-sm text-muted-foreground">{resolutionText(player)}</span>
            )}
            {group !== "done" && (player.received > 0 || player.paid > 0) && (
              <span className="text-sm text-muted-foreground">
                {player.received > 0 && `Entregó ${formatMoney(player.received)}. `}
                {player.paid > 0 && `Se le entregaron ${formatMoney(player.paid)}.`}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {actions(player, group)}
            <Button
              size="sm"
              variant="ghost"
              aria-expanded={isExpanded}
              onClick={() => toggle(player.playerId)}
            >
              Detalle
              <ChevronDownIcon className={cn("transition-transform", isExpanded && "rotate-180")} />
            </Button>
          </div>
        </div>
        {isExpanded && (
          <div className="grid grid-cols-1 gap-x-6 gap-y-1 rounded-lg bg-muted/40 p-3 text-sm sm:grid-cols-2">
            <DetailItem label="Entró con" value={player.openingBalance} />
            <DetailItem label="Jugó" value={player.played} />
            <DetailItem label="Premios" value={player.prizes} />
            <DetailItem label="Recargas en la jornada" value={player.recharges} />
            <DetailItem label="Puntos restados en la jornada" value={-player.payouts} />
            <DetailItem label="Terminó con" value={player.closingBalance} />
            <div
              role="separator"
              aria-hidden="true"
              className="my-1 border-t border-dashed border-muted-foreground/50 sm:col-span-2"
            />
            <DetailItem label="Total" value={balance} strong />
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="flex flex-col gap-4 py-4 md:gap-6 md:py-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <Button
            variant="link"
            className="h-auto min-h-6 p-0 text-muted-foreground max-lg:min-h-11"
            nativeButton={false}
            render={<Link href="/settlement" />}
          >
            <ArrowLeftIcon />
            Liquidaciones
          </Button>
          <h2 className="text-2xl font-semibold">Liquidación · Jornada #{settlement.number}</h2>
          <p className="text-sm text-muted-foreground">
            Terminó el {settlement.endedAtLabel} · {settlement.players.length} jugadores
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Button
            variant="outline"
            size="sm"
            nativeButton={false}
            render={<Link href={`/reports/games/${settlement.gameSessionId}`} />}
          >
            <FileTextIcon />
            Ver reporte de la jornada
          </Button>
          {isOpen ? (
            <Badge
              className={cn(
                "h-7 px-3",
                unresolved > 0
                  ? "bg-warning/15 text-warning"
                  : "bg-success/15 text-success"
              )}
            >
              {unresolved > 0 ? `${unresolved} por resolver` : "Todo resuelto"}
            </Badge>
          ) : (
            <Badge variant="secondary" className="h-7 gap-1 px-3">
              <LockIcon className="size-3" />
              Cerrada el {settlement.closedAtLabel}
            </Badge>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <SummaryCard
          label="Pendientes"
          value={formatMoney(sum(groups.collect))}
          detail={`${groups.collect.length} jugador${groups.collect.length === 1 ? "" : "es"}`}
          tone="danger"
        />
        <SummaryCard
          label="A favor"
          value={formatMoney(sum(groups.pay))}
          detail={`${groups.pay.length} jugador${groups.pay.length === 1 ? "" : "es"}`}
          tone="success"
        />
   
        <SummaryCard
          label="Completados"
          value={`${groups.done.length} de ${settlement.players.length}`}
          detail={unresolved === 0 ? "Nada por resolver" : `Faltan ${unresolved}`}
        />
      </div>

      {(["collect", "pay", "done"] as const).map(
        (group) =>
          groups[group].length > 0 && (
            <section key={group} className="flex flex-col gap-2">
              <h2 className="text-sm font-medium text-muted-foreground">{GROUP_TITLES[group]}</h2>
              <ul className="overflow-hidden rounded-xl border">{groups[group].map((p) => row(p, group))}</ul>
            </section>
          )
      )}

      {canAct && (
        <div className="flex justify-end border-t pt-4">
          <Button
            variant={unresolved > 0 ? "outline" : "default"}
            onClick={() => {
              setCloseRequestId(crypto.randomUUID())
              setIsCloseOpen(true)
            }}
          >
            <LockIcon />
            Cerrar liquidación
          </Button>
        </div>
      )}

      {dialog && dialog.kind !== "status" && (
        <AccountMovementDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          direction={dialog.kind}
          player={{
            id: dialog.player.playerId,
            name: dialog.player.name,
            nickname: dialog.player.nickname,
            balance: dialog.player.currentBalance,
          }}
          onConfirm={handleMovement}
        />
      )}
      {dialog && dialog.kind === "status" && (
        <BalanceStatusDialog
          open
          onOpenChange={(open) => !open && setDialog(null)}
          player={{
            name: dialog.player.name,
            balance: dialog.player.currentBalance,
            status: dialog.status,
            note: dialog.player.note,
          }}
          onConfirm={handleStatus}
        />
      )}

      <AlertDialog open={isCloseOpen} onOpenChange={setIsCloseOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Cerrar la liquidación?</AlertDialogTitle>
            <AlertDialogDescription>
              {unresolved > 0
                ? `Quedan ${unresolved} jugador${unresolved === 1 ? "" : "es"} sin resolver; quedarán así en el registro. `
                : "Todos los jugadores están resueltos. "}
              Después solo se podrá consultar; los movimientos de puntos siguientes se hacen desde Jugadores.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button loading={isPending} onClick={handleClose}>
              Cerrar liquidación
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
