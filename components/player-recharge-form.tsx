"use client"

import * as React from "react"

import {
  AmountField,
  FormMessage,
  NotesField,
  PanelBody,
  QuickAmounts,
  SummaryRows,
} from "@/components/balance-dialog-parts"
import { useAmountFormat } from "@/components/amount-unit"
import { ConfirmMovementDialog } from "@/components/confirm-movement-dialog"
import { LastNoteNotice, useLastNote } from "@/components/last-note"
import { Button } from "@/components/ui/button"
import { useRoundDraft } from "@/lib/round-draft/context"
import { getLastRechargeActivity } from "@/lib/round-draft/selectors"
import type { DraftPlayer } from "@/lib/round-draft/types"

const PRESET_AMOUNTS = [10, 20, 40, 50, 100, 200]

// "Recarga" tab of the balance dialog (live game): the player pays the house.
// The rail (name and balance) is drawn by the dialog. Only the amount and a
// note are asked; the player's last note shows above the note (item 1.4).
export function PlayerRechargeForm({
  player,
  onDone,
}: {
  player: DraftPlayer
  /** The recharge was sent: the dialog closes. */
  onDone: () => void
}) {
  const { state, rechargeBalance } = useRoundDraft()
  const [amount, setAmount] = React.useState("")
  const [note, setNote] = React.useState("")
  const lastNote = useLastNote(player.id)
  const unit = useAmountFormat()
  // One recharge per dialog opening: a double click reuses the same request.
  const [requestKey] = React.useState(() => crypto.randomUUID())
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false)

  const netBalance = player.balance
  const parsedAmount = Number.parseFloat(amount)
  const hasAmount = Number.isFinite(parsedAmount) && parsedAmount > 0
  const isValid = hasAmount

  const lastRecharge = getLastRechargeActivity(state, player.id)

  // The form's button opens the confirmation; confirming records the recharge.
  const sent = React.useRef(false)

  function handleConfirm() {
    if (!isValid || sent.current) return
    sent.current = true
    rechargeBalance(player.id, parsedAmount, note.trim() || null, requestKey)
    onDone()
  }

  return (
    <PanelBody>
      <AmountField
        label={unit.points ? "Puntos a agregar" : "Monto a agregar"}
        inputMode="numeric"
        value={amount}
        onChange={setAmount}
      />
      <QuickAmounts
        options={PRESET_AMOUNTS.map((p) => ({
          label: unit.format(p),
          amount: p,
        }))}
        current={parsedAmount}
        onPick={(value) => setAmount(String(value))}
      />

      <LastNoteNotice note={lastNote} />
      <NotesField id="recharge-note" value={note} onChange={setNote} />

      {hasAmount ? (
        <SummaryRows
          rows={[
            {
              label: unit.points ? "Puntos actuales" : "Saldo actual",
              value: unit.signed(netBalance),
            },
            { label: "Recarga", value: `+${unit.format(parsedAmount)}` },
          ]}
          total={{
            label: unit.points ? "Puntos finales" : "Saldo final",
            value: unit.signed(netBalance + parsedAmount),
          }}
        />
      ) : (
        <FormMessage>
          {unit.points
            ? "Selecciona o ingresa los puntos a agregar."
            : "Selecciona o ingresa los puntos a agregar."}
        </FormMessage>
      )}

      <Button
        className="w-full rounded-xl"
        size="lg"
        disabled={!isValid}
        onClick={() => setIsConfirmOpen(true)}
      >
        Confirmar recarga
      </Button>

      {isValid && (
        <ConfirmMovementDialog
          open={isConfirmOpen}
          onOpenChange={setIsConfirmOpen}
          kind="recharge"
          amount={parsedAmount}
          playerName={player.name}
          playerNickname={player.nickname ?? ""}
          usual={lastRecharge?.amount ?? null}
          onConfirm={handleConfirm}
        />
      )}
    </PanelBody>
  )
}
