import { formatMoney } from "@/lib/rounds"

// The settlement of an ended game session (public.settlements /
// settlement_players, BACKEND_PLAN.md §5b as redesigned in Phase 4d2): a task
// list, one row per player, worked until nobody is left to resolve.

export type SettlementResolution =
  | "paid_in"
  | "paid_out"
  | "play"
  | "pending_payout"
  | "owes"
  | "settled"

/** What the admin can mark by hand (the rest comes from collecting or paying). */
export type SettlementMark = "play" | "pending_payout"

const RESOLUTIONS: SettlementResolution[] = [
  "paid_in",
  "paid_out",
  "play",
  "pending_payout",
  "owes",
  "settled",
]

export function isSettlementResolution(value: unknown): value is SettlementResolution {
  return RESOLUTIONS.includes(value as SettlementResolution)
}

export interface SettlementPlayer {
  playerId: number
  name: string
  /** Shown in "Sumar puntos" / "Restar puntos" ("" when none). */
  nickname: string
  /** How the game session went for the player. */
  openingBalance: number
  /** Numbers bought, net of refunds (negative). */
  played: number
  prizes: number
  /** Money in and out during the game session. */
  recharges: number
  payouts: number
  closingBalance: number
  /** Collected and paid from this settlement. */
  received: number
  paid: number
  resolution: SettlementResolution | null
  note: string | null
  resolvedAt: string | null
  /** Balance kept when the settlement was closed. */
  finalBalance: number | null
  /** Live balance (account, or the active game session when playing). */
  currentBalance: number
  inGame: boolean
}

export interface Settlement {
  gameSessionId: number
  number: number
  endedAtLabel: string
  status: "open" | "closed"
  closedAtLabel: string | null
  players: SettlementPlayer[]
}

export interface SettlementListItem {
  gameSessionId: number
  number: number
  endedAtLabel: string
  status: "open" | "closed"
  players: number
  unresolved: number
}

export type SettlementGroup = "collect" | "pay" | "done"

/** Balance shown for a player: live while open, as kept once closed. */
export function shownBalance(player: SettlementPlayer, status: Settlement["status"]): number {
  return status === "closed" ? (player.finalBalance ?? player.closingBalance) : player.currentBalance
}

export function settlementGroup(player: SettlementPlayer): SettlementGroup {
  if (player.resolution !== null) return "done"
  return player.currentBalance < 0 ? "collect" : "pay"
}

/** Whether a player still needs a decision in the settlement. Moving points
 *  (receiving or paying) resolves the item, and a player in debt is listed but
 *  never pending: only the ones who ended with points in favor are. */
export function needsResolution(player: {
  resolution: SettlementResolution | string | null
  closingBalance: number
}): boolean {
  return player.resolution === null && player.closingBalance > 0
}

/** What was done with a resolved player, e.g. "Entregó 60 PTS" or
 *  "Pendiente de entrega · no localizado". */
export function resolutionText(player: SettlementPlayer): string {
  const note = player.note ? ` · ${player.note}` : ""
  switch (player.resolution) {
    case "paid_in":
      return `Entregó ${formatMoney(player.received)}`
    case "paid_out":
      return `Se le entregaron ${formatMoney(player.paid)}`
    case "play":
      return `Deja sus puntos para jugar${note}`
    case "pending_payout":
      return `Pendiente de entrega${note}`
    case "owes":
      return `Queda en contra${note}`
    case "settled":
      return "Terminó al día"
    default:
      return "Por resolver"
  }
}
