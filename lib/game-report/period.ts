import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"

import {
  formatDayShort,
  formatHouseDateTime,
  formatPeriod,
  houseDayOf,
  houseDayRange,
  nextDay,
} from "./format"
import { houseResult, SALE_TYPES, saleAmount } from "./ledger"
import type { PeriodCash, PeriodDay, PeriodReport } from "./types"

// Reportes → Diario / Mensual (BACKEND_PLAN.md Phase 6b2): what happened in a
// period of the house, computed in TypeScript from the ledger. A game session
// counts on the day it started; a cash move on the day it was registered,
// both in the house's time zone. Cash has two origins: in a game session
// (the row has a game_session_id) and outside one (settlement and /players).

type Client = SupabaseClient<Database>

const PAGE_SIZE = 1000
const TOP = 5

// The API returns at most 1000 rows per request. The first page also says how
// many rows there are (`count`), so the rest are requested together instead of
// one after another: a month of a busy house is tens of pages.
async function readPaged<T>(
  page: (
    from: number,
    to: number
  ) => PromiseLike<{ data: T[] | null; error: unknown; count: number | null }>
): Promise<T[]> {
  const first = await page(0, PAGE_SIZE - 1)
  if (first.error) throw first.error
  const rows = first.data ?? []
  const total = first.count ?? rows.length
  if (rows.length < PAGE_SIZE || total <= PAGE_SIZE) return rows
  const rest = await Promise.all(
    Array.from({ length: Math.ceil((total - PAGE_SIZE) / PAGE_SIZE) }, (_, i) => {
      const from = PAGE_SIZE * (i + 1)
      return page(from, from + PAGE_SIZE - 1)
    })
  )
  for (const { data, error } of rest) {
    if (error) throw error
    rows.push(...(data ?? []))
  }
  return rows
}

// The only ledger types that count as sales (`saleAmount`): the rest of the
// rows (balances opened and closed, moves, prizes, recharges…) are never read.
const SALE_ROW_TYPES = [...SALE_TYPES, "adjustment"]

/** Net sales per player over some game sessions. The database adds them up
 *  (`period_player_sales`, *_period_player_sales.sql): a busy month is tens of
 *  thousands of ledger rows. Until that function exists, or if it fails, the
 *  rows are read and summed here (same rule, `saleAmount`). */
async function fetchPlayerSales(
  supabase: Client,
  sessionIds: number[]
): Promise<Map<number, number>> {
  const sales = new Map<number, number>()
  if (sessionIds.length === 0) return sales
  const { data, error } = await supabase.rpc("period_player_sales", {
    p_game_session_ids: sessionIds,
  })
  if (!error && data) {
    for (const row of data) sales.set(row.player_id, Number(row.sales))
    return sales
  }
  const ledger = await readPaged((a, b) =>
    supabase
      .from("activity_log")
      .select("id, player_id, type, amount", { count: "exact" })
      .in("game_session_id", sessionIds)
      .in("type", SALE_ROW_TYPES)
      .not("player_id", "is", null)
      .not("amount", "is", null)
      .order("id")
      .range(a, b)
  )
  for (const row of ledger) {
    const sale = saleAmount(row.type, row.amount)
    if (sale === 0 || row.player_id === null) continue
    sales.set(row.player_id, (sales.get(row.player_id) ?? 0) + sale)
  }
  return sales
}

function daysBetween(from: string, to: string): string[] {
  const days: string[] = []
  for (let day = from; day <= to; day = nextDay(day)) days.push(day)
  return days
}

function top(totals: Map<number, number>, names: Map<number, string>) {
  return [...totals]
    .filter(([, amount]) => amount > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, TOP)
    .map(([playerId, amount]) => ({
      playerId,
      name: names.get(playerId) ?? "Jugador",
      amount,
    }))
}

/** The report of the house's days `from`..`to` (inclusive, "YYYY-MM-DD"). */
export async function fetchPeriodReport(
  supabase: Client,
  houseId: number,
  from: string,
  to: string,
  timeZone: string
): Promise<PeriodReport> {
  const start = houseDayRange(from, timeZone).start
  const end = houseDayRange(to, timeZone).end

  const [sessions, cashRows, players] = await Promise.all([
    supabase
      .from("game_sessions")
      .select(
        "id, number, status, started_at, house_balance, game_session_rounds(status, winning_numbers, margin_gifts, margin_unsold_losing, margin_unsold_winning), round_winners(player_id, prize), tickets(count), game_session_players(player_id, removed_at)"
      )
      .eq("house_id", houseId)
      .gte("started_at", start)
      .lt("started_at", end)
      .order("number"),
    readPaged((a, b) =>
      supabase
        .from("activity_log")
        .select("id, created_at, type, amount, game_session_id", { count: "exact" })
        .eq("house_id", houseId)
        .in("type", ["recharge", "payout"])
        .gte("created_at", start)
        .lt("created_at", end)
        .order("id")
        .range(a, b)
    ),
    supabase.from("players").select("id, name").eq("house_id", houseId),
  ])
  if (sessions.error) throw sessions.error
  if (players.error) throw players.error
  const names = new Map(players.data.map((p) => [p.id, p.name]))

  // House result and who played the most (net sales per player).
  const played = await fetchPlayerSales(
    supabase,
    sessions.data.map((g) => g.id)
  )
  let sales = 0
  for (const amount of played.values()) sales += amount
  let prizes = 0
  let gifts = 0
  let unsoldLosing = 0
  let unsoldWinning = 0
  let roundsPlayed = 0
  let tickets = 0
  const won = new Map<number, number>()
  const activePlayers = new Set<number>()
  const houseByDay = new Map<string, { total: number; count: number }>()
  for (const g of sessions.data) {
    for (const w of g.round_winners) {
      prizes += Number(w.prize)
      won.set(w.player_id, (won.get(w.player_id) ?? 0) + Number(w.prize))
    }
    for (const r of g.game_session_rounds) {
      if (r.status !== "closed") continue
      gifts += Number(r.margin_gifts ?? 0)
      unsoldLosing += Number(r.margin_unsold_losing ?? 0)
      unsoldWinning += Number(r.margin_unsold_winning ?? 0)
      if (r.winning_numbers.some((n) => n !== null)) roundsPlayed += 1
    }
    tickets += g.tickets[0]?.count ?? 0
    for (const p of g.game_session_players)
      if (p.removed_at === null) activePlayers.add(p.player_id)
    const day = houseDayOf(g.started_at, timeZone)
    const entry = houseByDay.get(day) ?? { total: 0, count: 0 }
    entry.total += Number(g.house_balance)
    entry.count += 1
    houseByDay.set(day, entry)
  }

  // Cash by origin, and the net cash of each day.
  let cash: PeriodCash | null = null
  const cashByDay = new Map<string, number>()
  for (const row of cashRows) {
    cash ??= {
      inGame: { recharges: 0, payouts: 0 },
      outside: { recharges: 0, payouts: 0 },
    }
    const bucket = row.game_session_id !== null ? cash.inGame : cash.outside
    const amount = Number(row.amount ?? 0)
    // A payout's amount is negative in the ledger.
    if (row.type === "recharge") bucket.recharges += amount
    else bucket.payouts += -amount
    const day = houseDayOf(row.created_at, timeZone)
    cashByDay.set(day, (cashByDay.get(day) ?? 0) + amount)
  }

  const days: PeriodDay[] = daysBetween(from, to).map((day) => ({
    day,
    label: formatDayShort(day),
    gameSessions: houseByDay.get(day)?.count ?? 0,
    houseTotal: houseByDay.get(day)?.total ?? 0,
    netCash: cashByDay.get(day) ?? 0,
  }))

  return {
    from,
    to,
    label: formatPeriod(from, to),
    house: houseResult({ sales, prizes, gifts, unsoldLosing, unsoldWinning }),
    cash,
    activity: {
      gameSessions: sessions.data.length,
      roundsPlayed,
      players: activePlayers.size,
      tickets,
    },
    topPlayers: { played: top(played, names), won: top(won, names) },
    days,
    gameSessions: sessions.data.map((g) => ({
      id: g.id,
      number: g.number,
      day: houseDayOf(g.started_at, timeZone),
      active: g.status === "active",
      startedAtLabel: formatHouseDateTime(g.started_at, timeZone),
    })),
  }
}
