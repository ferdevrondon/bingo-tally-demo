"use client"

import { useRouter } from "next/navigation"
import * as React from "react"

import { PeriodReportView } from "@/components/period-report"
import { RoundsDateFilter } from "@/components/rounds-date-filter"
import { dateToDay, dayToDate } from "@/lib/day-param"
import type { PeriodReport } from "@/lib/game-report/types"
import { cn } from "@/lib/utils"

// Reportes → Diario: one day of the house; the day lives in the URL (?date=).
export function DailyReport({ report }: { report: PeriodReport }) {
  const router = useRouter()
  const [isPending, startTransition] = React.useTransition()
  return (
    <div
      className={cn("flex flex-col gap-4 px-4 lg:px-6", isPending && "pointer-events-none opacity-60 transition-opacity")}
      aria-busy={isPending}
    >
      <div className="flex justify-end">
        <RoundsDateFilter
          date={dayToDate(report.from)}
          onDateChange={(date) =>
            startTransition(() => router.push(`/reports/daily?date=${dateToDay(date)}`))
          }
        />
      </div>
      <PeriodReportView report={report} />
    </div>
  )
}
