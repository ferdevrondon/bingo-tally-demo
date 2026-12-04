"use client"

import type * as React from "react"
import Link from "next/link"

import {
  HouseResultWaterfall,
  KpiCard,
  signTone,
} from "@/components/report-cards"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import type { PeriodReport } from "@/lib/game-report/types"
import { signedMoney } from "@/lib/round-draft/balance"
import { getPlayerChartColorClass } from "@/lib/round-draft/colors"
import { formatMoney } from "@/lib/rounds"
import { cn } from "@/lib/utils"

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("")
}

function cashTotals(report: PeriodReport) {
  const cash = report.cash
  return {
    inRecharges: cash?.inGame.recharges ?? 0,
    inPayouts: cash?.inGame.payouts ?? 0,
    outRecharges: cash?.outside.recharges ?? 0,
    outPayouts: cash?.outside.payouts ?? 0,
  }
}

function CashCard({ report }: { report: PeriodReport }) {
  const totals = cashTotals(report)
  return (
    <Card>
      <CardHeader>
        <CardTitle>Movimientos de puntos</CardTitle>
        <CardDescription>
          Recargas (entra) y puntos restados (sale). No es parte del resultado.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {report.cash === null ? (
          <p className="text-sm text-muted-foreground">
            No hubo recargas ni puntos restados.
          </p>
        ) : (
          <>
            <dl className="grid grid-cols-2 gap-3 text-sm">
              {(
                [
                  ["Durante la jornada", totals.inRecharges, totals.inPayouts],
                  ["Fuera de jornada", totals.outRecharges, totals.outPayouts],
                ] as const
              ).map(([label, recharges, payouts]) => (
                <div
                  key={label}
                  className="flex flex-col gap-1 rounded-xl bg-muted px-3.5 py-3"
                >
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="flex flex-col">
                    <span
                      className={cn(recharges === 0 && "text-muted-foreground")}
                    >
                      Recargas{" "}
                      <span className="font-bold tabular-nums">
                        {formatMoney(recharges)}
                      </span>
                    </span>
                    <span
                      className={cn(payouts === 0 && "text-muted-foreground")}
                    >
                      Restados{" "}
                      <span className="font-bold tabular-nums">
                        {formatMoney(payouts)}
                      </span>
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            <dl className="flex items-center justify-between border-t pt-3 text-sm font-bold">
              <dt>Total</dt>
              <dd className="flex gap-4 tabular-nums">
                <span>Recargas {formatMoney(totals.inRecharges + totals.outRecharges)}</span>
                <span>Restados {formatMoney(totals.inPayouts + totals.outPayouts)}</span>
              </dd>
            </dl>
            <p className="text-xs text-muted-foreground">
              &quot;Fuera de jornada&quot; son los movimientos de la liquidación
              y de Jugadores.
            </p>
          </>
        )}
      </CardContent>
    </Card>
  )
}

function TopList({
  title,
  rows,
  max,
  barClassName,
  colorOf,
}: {
  title: string
  rows: PeriodReport["topPlayers"]["played"]
  max: number
  barClassName: string
  colorOf: (playerId: number) => string
}) {
  return (
    <div className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold tracking-wider text-muted-foreground uppercase">
        {title}
      </h3>
      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">—</p>
      ) : (
        <ol className="flex flex-col gap-3">
          {rows.map((row, i) => (
            <li key={row.playerId} className="flex items-center gap-3">
              <span
                aria-hidden="true"
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white",
                  colorOf(row.playerId)
                )}
              >
                {initials(row.name)}
              </span>
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <div className="flex justify-between gap-2 text-sm">
                  <span className="truncate font-medium">
                    <span className="mr-1.5 text-muted-foreground tabular-nums">
                      {i + 1}
                    </span>
                    {row.name}
                  </span>
                  <span className="font-bold tabular-nums">
                    {formatMoney(row.amount)}
                  </span>
                </div>
                <div
                  aria-hidden="true"
                  className="h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={cn("h-full rounded-full", barClassName)}
                    style={{ width: `${(row.amount / max) * 100}%` }}
                  />
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

function TopPlayersCard({ report }: { report: PeriodReport }) {
  // The same player keeps one color in both lists.
  const ids = [
    ...new Set(
      [...report.topPlayers.played, ...report.topPlayers.won].map(
        (r) => r.playerId
      )
    ),
  ]
  const colorOf = (playerId: number) =>
    getPlayerChartColorClass(ids.indexOf(playerId))
  // Both lists share one scale, so what they played and won compare.
  const max = Math.max(
    1,
    ...[...report.topPlayers.played, ...report.topPlayers.won].map(
      (r) => r.amount
    )
  )
  return (
    <Card>
      <CardHeader>
        <CardTitle>Mejores jugadores</CardTitle>
        <CardDescription>
          Lo que jugó cada uno (neto) y lo que ganó en premios.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid grid-cols-[repeat(auto-fit,minmax(240px,1fr))] gap-7">
        <TopList
          title="Más jugó"
          rows={report.topPlayers.played}
          max={max}
          barClassName="bg-primary"
          colorOf={colorOf}
        />
        <TopList
          title="Más ganó"
          rows={report.topPlayers.won}
          max={max}
          barClassName="bg-success"
          colorOf={colorOf}
        />
      </CardContent>
    </Card>
  )
}

function HouseCard({
  report,
  showSessions,
}: {
  report: PeriodReport
  showSessions: boolean
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>De dónde sale el resultado</CardTitle>
        <CardDescription>
          De las jornadas que empezaron en el periodo ·{" "}
          {report.activity.tickets}{" "}
          {report.activity.tickets === 1 ? "cartón" : "cartones"}.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <HouseResultWaterfall house={report.house} />
        {showSessions && report.gameSessions.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {report.gameSessions.map((g) => (
              <Link
                key={g.id}
                href={`/reports/games/${g.id}`}
                title={g.startedAtLabel}
                className="rounded-full border px-3 py-1 text-xs font-medium hover:bg-muted"
              >
                Jornada #{g.number}
              </Link>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// The body of Reportes → Diario and Mensual (Phase 6b2): house result, cash
// by origin, activity and top players of the period.
// Mensual passes its calendar, which then lists the game sessions by day.
export function PeriodReportView({
  report,
  calendar,
}: {
  report: PeriodReport
  calendar?: React.ReactNode
}) {
  const house = report.house.total
  const sessions = report.activity.gameSessions
  const empty = sessions === 0 && report.cash === null
  const totals = cashTotals(report)
  const recharges = totals.inRecharges + totals.outRecharges
  const payouts = totals.inPayouts + totals.outPayouts

  if (empty) {
    return (
      <p className="rounded-xl border border-dashed p-6 text-sm text-muted-foreground">
        No hubo movimiento en este periodo.
      </p>
    )
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-4 @xl/main:grid-cols-2 @5xl/main:grid-cols-4">
        <KpiCard
          label="Resultado"
          footer={
            sessions > 0 && (
              <>
                Promedio{" "}
                <span className="font-medium text-foreground tabular-nums">
                  {signedMoney(Math.round(house / sessions))}
                </span>{" "}
                por jornada
              </>
            )
          }
        >
          <span className={signTone(house)}>{signedMoney(house)}</span>
        </KpiCard>
      </div>

      {calendar}
    </div>
  )
}
