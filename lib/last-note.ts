import type { SupabaseClient } from "@supabase/supabase-js"

import type { Database } from "@/lib/supabase/database.types"

/** The most recent note written on one of the player's cash moves (a suma,
 *  a resta or a live recharge), shown in every balance dialog and in its
 *  confirmation so the host reads it before moving money (item 1.4). */
export interface LastNote {
  text: string
  /** When the move was registered (ISO). */
  createdAt: string
}

/** Cash moves whose note is the host's own words. A correction's note is the
 *  reason for the correction, so it is left out. */
export async function fetchLastNote(
  supabase: SupabaseClient<Database>,
  houseId: number,
  playerId: number
): Promise<LastNote | null> {
  const { data, error } = await supabase
    .from("activity_log")
    .select("note, created_at")
    .eq("house_id", houseId)
    .eq("player_id", playerId)
    .in("type", ["recharge", "payout"])
    .is("corrects_id", null)
    .not("note", "is", null)
    .neq("note", "")
    .order("id", { ascending: false })
    .limit(1)
    .maybeSingle()
  if (error) throw error
  return toLastNote(data)
}

export function toLastNote(row: { note: string | null; created_at: string } | null): LastNote | null {
  const text = row?.note?.trim() ?? ""
  return row && text ? { text, createdAt: row.created_at } : null
}
