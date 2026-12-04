"use client"

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { useAmountFormat } from "@/components/amount-unit"
import { isLargeAmount } from "@/lib/movements"
import { cn } from "@/lib/utils"

/** "add" / "subtract": /players' Sumar / Restar (the same moves as
 *  "receive" / "payout", worded as points). */
type MovementKind =
  "recharge" | "receive" | "payout" | "add" | "subtract" | "transfer"

// The last look before any cash move is recorded (recarga in the live game,
// "Sumar puntos", "Restar puntos") or a balance is handed to another player: a typo like 1000 for 100 is caught here
// instead of needing a correction in "Últimos movimientos" later. Confirming
// is what records the move. One plain paragraph at body size: "Vas a
// registrar 100 PTS para el saldo de NAME - NICK. ¿Confirmas esta
// transacción?" (item 1.5), and the buttons side by side.
export function ConfirmMovementDialog({
  open,
  onOpenChange,
  kind,
  amount,
  playerName,
  toPlayerName,
  playerNickname = "",
  usual = null,
  onConfirm,
  pending,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  kind: MovementKind
  amount: number
  playerName: string
  /** kind "transfer": the player who receives it (`playerName` gives it). */
  toPlayerName?: string
  /** The player's nickname, "NAME - NICK"; "" when none. */
  playerNickname?: string
  /** The player's usual amount, when known (marks a large amount). */
  usual?: number | null
  onConfirm: () => void
  /** When given, the request runs behind this dialog: it stays open with a
   *  spinner until the caller closes it, and a second click does nothing.
   *  Without it, confirming closes the dialog at once. */
  pending?: boolean
}) {
  const unit = useAmountFormat()
  const who = playerNickname ? `${playerName} - ${playerNickname}` : playerName
  const strong = "font-semibold text-foreground"
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="sm:max-w-xl">
        <AlertDialogHeader className="place-items-start text-left">
          <AlertDialogTitle className="text-sm leading-relaxed font-normal text-foreground">
            {kind === "transfer" ? (
              <>
                Vas a transferir{" "}
                <span className={cn(strong, "tabular-nums")}>
                  {unit.format(amount)}
                </span>{" "}
                de <span className={strong}>{playerName}</span> a{" "}
                <span className={strong}>{toPlayerName}</span>.
              </>
            ) : kind === "add" || kind === "subtract" ? (
              <>
                Vas a {kind === "add" ? "sumar" : "restar"}{" "}
                <span className={cn(strong, "tabular-nums")}>
                  {unit.format(amount)}
                </span>{" "}
                {kind === "add" ? "a los" : "de los"} puntos de{" "}
                <span className={strong}>{who}</span>.
              </>
            ) : kind === "payout" ? (
              <>
                Vas a restar{" "}
                <span className={cn(strong, "tabular-nums")}>
                  {unit.format(amount)}
                </span>{" "}
                de los puntos de <span className={strong}>{who}</span>.
              </>
            ) : (
              <>
                Vas a sumar{" "}
                <span className={cn(strong, "tabular-nums")}>
                  {unit.format(amount)}
                </span>{" "}
                a los puntos de <span className={strong}>{who}</span>.
              </>
            )}{" "}
            ¿Confirmas esta transacción?
          </AlertDialogTitle>
          {isLargeAmount(amount, usual) && (
            <p className="text-sm font-medium text-destructive">
              {unit.points
                ? "Es una cantidad alta de puntos: revisa que esté bien escrita."
                : "Son puntos altos: revisa que esté bien escrito."}
            </p>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-row justify-end">
          <AlertDialogCancel disabled={pending}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            loading={pending}
            onClick={() => {
              if (pending) return
              onConfirm()
              if (pending === undefined) onOpenChange(false)
            }}
          >
            {kind === "transfer"
              ? "Sí, transferir"
              : kind === "add"
                ? "Sí, sumar"
                : kind === "subtract"
                  ? "Sí, restar"
                  : "Sí, registrar"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
