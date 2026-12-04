"use client"

import * as React from "react"

import { useHouse } from "@/components/house-provider"
import { formatHouseDateTime } from "@/lib/game-report/format"
import { fetchLastNote, type LastNote } from "@/lib/last-note"
import { createClient } from "@/lib/supabase/client"
import { cn } from "@/lib/utils"

/** The player's last note (lib/last-note.ts), read once when a balance
 *  dialog opens. `undefined` while it loads, `null` when there is none. */
export function useLastNote(playerId: number | null | undefined): LastNote | null | undefined {
  const house = useHouse()
  const houseId = house?.houseId ?? null
  const [state, setState] = React.useState<{
    key: string
    note: LastNote | null
  } | null>(null)
  const key = `${houseId}:${playerId}`

  React.useEffect(() => {
    if (houseId === null || playerId == null) return
    let cancelled = false
    fetchLastNote(createClient(), houseId, playerId)
      .then((note) => {
        if (!cancelled) setState({ key, note })
      })
      .catch(() => {
        // Only a help for the host: a failed read shows "Sin notas".
        if (!cancelled) setState({ key, note: null })
      })
    return () => {
      cancelled = true
    }
  }, [houseId, playerId, key])

  if (houseId === null || playerId == null) return null
  return state?.key === key ? state.note : undefined
}

/** A sticky note with a clock inside (lucide has none): the last note and
 *  when it was written. Same 24px grid and 2px stroke as the lucide icons. */
export function StickyNoteClockIcon({ className }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M21 9a2.4 2.4 0 0 0-.706-1.706l-3.588-3.588A2.4 2.4 0 0 0 15 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2z" />
      <path d="M15 3v5a1 1 0 0 0 1 1h5" />
      <circle cx="10" cy="14" r="4" />
      <path d="M10 12v2l1.25 1" />
    </svg>
  )
}

/** The player's last note on one line, with when it was written: "texto ·
 *  2 dic 2026, 5:30 p.m.", or "Sin notas". A long note is cut with an
 *  ellipsis; hovering shows it whole. */
export function LastNoteNotice({
  note,
  className,
}: {
  note: LastNote | null | undefined
  className?: string
}) {
  const house = useHouse()
  const timezone = house?.timezone ?? "UTC"
  const when = note ? formatHouseDateTime(note.createdAt, timezone) : ""
  return (
    <div
      className={cn(
        "flex min-w-0 items-center gap-2 rounded-lg border border-dashed bg-muted/40 px-3 py-2 text-sm",
        className
      )}
      aria-live="polite"
      aria-label={note ? `Última nota: ${note.text}, ${when}` : undefined}
      title={note ? `${note.text} · ${when}` : undefined}
    >
      <StickyNoteClockIcon className="size-4 shrink-0 text-muted-foreground" />
      {note === undefined ? (
        <span className="truncate text-muted-foreground">Cargando…</span>
      ) : note === null ? (
        <span className="truncate text-muted-foreground">Sin notas</span>
      ) : (
        <span className="min-w-0 truncate">
          <span className="text-foreground">{note.text}</span>
          <span className="text-muted-foreground"> · {when}</span>
        </span>
      )}
    </div>
  )
}
