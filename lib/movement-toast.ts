import { toast } from "sonner"

import {
  GAME_ACTION_ERROR_MESSAGES,
  type GameActionResult,
} from "@/lib/data/game-action-result"

// The notice at the top of the app for a points move (suma, resta, recarga):
// "Registrando…" while the request runs, then the same toast turns into the
// result, with who and how much, so the user knows to wait and when it's done.

export function startMovementToast(loading: string) {
  const id = toast.loading(loading)
  return {
    success(message: string, description?: string) {
      toast.success(message, { id, description })
    },
    error(message: string) {
      toast.error(message, { id })
    },
    dismiss() {
      toast.dismiss(id)
    },
  }
}

/** Shows the result of a move on its toast; true when it was saved. */
export function finishMovementToast(
  movement: ReturnType<typeof startMovementToast>,
  result: GameActionResult,
  message: string,
  description?: string
): boolean {
  if (result.ok) {
    movement.success(message, description)
    return true
  }
  if (result.error === "session_replaced") movement.dismiss()
  else movement.error(GAME_ACTION_ERROR_MESSAGES[result.error])
  return false
}
