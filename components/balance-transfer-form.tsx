"use client"

import * as React from "react"

import {
  AmountField,
  FormMessage,
  NotesField,
  PanelBody,
  QuickAmounts,
  SelectField,
  SummaryRows,
} from "@/components/balance-dialog-parts"
import { useAmountFormat } from "@/components/amount-unit"
import { ConfirmMovementDialog } from "@/components/confirm-movement-dialog"
import { PlayerCombobox } from "@/components/tickets-board"
import { Button } from "@/components/ui/button"
import { runOnce } from "@/lib/run-once"

export interface TransferPlayer {
  id: number
  name: string
  /** Signed balance: where their money lives right now (the game session
   *  while they play, otherwise their account). */
  balance: number
}

export interface TransferValues {
  toPlayerId: number
  amount: number
  note: string | null
  /** One per dialog opening: a double click records the transfer once. */
  requestId: string
}

const PRESET_AMOUNTS = [10, 20, 50]

// "Transferencia" tab of the balance dialog: a player hands part of their
// balance in favor to another one. It is not cash (the house neither collects
// nor pays anything). Only up to the sender's balance;
// the receiver can have any balance (a debt goes down).
export function BalanceTransferForm({
  from,
  candidates,
  onConfirm,
  onDone,
}: {
  from: TransferPlayer
  /** The players that can receive it (everyone but the sender). */
  candidates: TransferPlayer[]
  /** Resolves true when saved; the dialog closes then. */
  onConfirm: (values: TransferValues) => Promise<boolean>
  /** The transfer was saved: the dialog closes. */
  onDone: () => void
}) {
  const [toPlayerId, setToPlayerId] = React.useState<number | null>(null)
  const [amount, setAmount] = React.useState("")
  const [note, setNote] = React.useState("")
  const unit = useAmountFormat()
  const [requestId] = React.useState(() => crypto.randomUUID())
  const [isConfirmOpen, setIsConfirmOpen] = React.useState(false)
  const [isPending, startTransition] = React.useTransition()
  const inFlight = React.useRef(false)

  const receiver = candidates.find((p) => p.id === toPlayerId) ?? null
  const hasBalance = from.balance > 0
  const parsedAmount = Number.parseFloat(amount)
  const hasAmount = Number.isFinite(parsedAmount) && parsedAmount > 0
  const exceeds = hasAmount && parsedAmount > from.balance
  const isValid = hasAmount && !exceeds && receiver !== null && hasBalance

  function handleConfirm() {
    if (!isValid || receiver === null || isPending || inFlight.current) return
    startTransition(() =>
      runOnce(inFlight, async () => {
        try {
          const saved = await onConfirm({
            toPlayerId: receiver.id,
            amount: parsedAmount,
            note: note.trim() || null,
            requestId,
          })
          if (saved) onDone()
        } finally {
          setIsConfirmOpen(false)
        }
      })
    )
  }

  const presets = [
    ...PRESET_AMOUNTS.filter((preset) => preset <= from.balance).map((p) => ({
      label: unit.format(p),
      amount: p,
    })),
    ...(hasBalance
      ? [{ label: `Todo ${unit.format(from.balance)}`, amount: from.balance }]
      : []),
  ]
  const delta = hasAmount ? parsedAmount : 0

  return (
    <PanelBody>
      <SelectField label="Enviar a">
        <PlayerCombobox
          players={candidates}
          value={toPlayerId}
          onChange={setToPlayerId}
          disabled={!hasBalance}
          placeholder="Busca un jugador"
          className="w-full"
        />
      </SelectField>

      <AmountField
        label={unit.points ? "Puntos a transferir" : "Monto a transferir"}
        value={amount}
        onChange={setAmount}
        step={0.01}
        disabled={!hasBalance}
        hint={`Disponible ${unit.format(Math.max(from.balance, 0))}`}
      />
      <QuickAmounts
        options={presets}
        current={parsedAmount}
        onPick={(value) => setAmount(String(value))}
      />

      <NotesField
        id="transfer-note"
        value={note}
        onChange={setNote}
        disabled={!hasBalance}
      />

      <SummaryRows
        rows={[
          {
            label: `${unit.points ? "Puntos" : "Saldo"} de ${from.name}`,
            value: `${unit.signed(from.balance)} → ${unit.signed(from.balance - delta)}`,
          },
          {
            label: `${unit.points ? "Puntos" : "Saldo"} de ${receiver?.name ?? "destino"}`,
            value: receiver
              ? `${unit.signed(receiver.balance)} → ${unit.signed(receiver.balance + delta)}`
              : "— → —",
          },
        ]}
      />
      {!hasBalance ? (
        <FormMessage>
          {unit.points
            ? "Solo se pueden transferir puntos a favor."
            : "Solo se puede transferir saldo a favor."}
        </FormMessage>
      ) : exceeds ? (
        <FormMessage tone="destructive">
          {`No puede transferir más que ${unit.points ? "sus puntos" : "su saldo"} a favor (${unit.format(from.balance)}).`}
        </FormMessage>
      ) : !isValid ? (
        <FormMessage>Elige a quién y cuánto.</FormMessage>
      ) : null}

      <Button
        className="w-full rounded-xl"
        size="lg"
        loading={isPending}
        disabled={!isValid}
        onClick={() => setIsConfirmOpen(true)}
      >
        Confirmar transferencia
      </Button>

      {isValid && receiver !== null && (
        <ConfirmMovementDialog
          open={isConfirmOpen}
          onOpenChange={setIsConfirmOpen}
          kind="transfer"
          amount={parsedAmount}
          playerName={from.name}
          toPlayerName={receiver.name}
          onConfirm={handleConfirm}
          pending={isPending}
        />
      )}
    </PanelBody>
  )
}
