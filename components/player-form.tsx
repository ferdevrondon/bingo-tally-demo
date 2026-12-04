"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { findNicknameOwner, type PlayerInput } from "@/lib/players"

const emptyPlayer: PlayerInput = {
  name: "",
  nickname: "",
}

export interface PlayerFormProps {
  /** callback con los datos del jugador al enviar; si devuelve una promesa, el botón queda en espera */
  onSubmit: (player: PlayerInput) => void | Promise<void>
  /** callback opcional, ej. para cerrar el drawer/dialog que contiene el formulario */
  onCancel?: () => void
  /** valores iniciales, ej. al editar un jugador existente */
  initialValues?: PlayerInput
  /** texto del botón de enviar. Default: "Agregar jugador" */
  submitLabel?: string
  className?: string
  /**
   * "card" (default) envuelve el formulario en un Card con su propio título,
   * útil como componente independiente. "plain" solo renderiza los campos,
   * útil cuando el formulario ya va dentro de un Dialog/Drawer con su propio header.
   */
  variant?: "card" | "plain"
  /** The house's players, to refuse a nickname another one already uses
   *  (unique among active players). */
  players?: readonly { id: number; name: string; nickname?: string }[]
  /** The player being edited, who may keep their own nickname. */
  playerId?: number
}

// Los saldos no se capturan aquí: son por jornada (BACKEND_PLAN.md regla 7).
// El nombre y el nickname se guardan en mayúsculas (también lo garantiza la
// base de datos). Solo se guardan el nombre y el nickname: ni contacto, ni
// banco, ni método de pago, ni VIP (seguridad de datos).
export function PlayerForm({
  onSubmit,
  onCancel,
  initialValues = emptyPlayer,
  submitLabel = "Agregar jugador",
  className,
  variant = "card",
  players = [],
  playerId,
}: PlayerFormProps) {
  const [player, setPlayer] = React.useState<PlayerInput>(initialValues)
  const [isPending, startTransition] = React.useTransition()
  const nicknameOwner = findNicknameOwner(player.nickname, players, playerId)

  function updateField<K extends keyof PlayerInput>(key: K, value: PlayerInput[K]) {
    setPlayer((prev) => ({ ...prev, [key]: value }))
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (nicknameOwner) return
    startTransition(async () => {
      await onSubmit(player)
    })
  }

  const form = (
    <form onSubmit={handleSubmit} className={cn(variant === "plain" && className)}>
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="player-name" className="gap-1">
            Nombre<span className="text-destructive">*</span>
          </FieldLabel>
          <Input
            id="player-name"
            value={player.name}
            onChange={(e) => updateField("name", e.target.value.toUpperCase())}
            placeholder="JUAN PÉREZ"
            className="uppercase"
            required
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="player-nickname">Nickname</FieldLabel>
          <Input
            id="player-nickname"
            value={player.nickname}
            onChange={(e) => updateField("nickname", e.target.value.toUpperCase())}
            placeholder="JUANPE"
            className="uppercase"
            aria-invalid={nicknameOwner !== null}
          />
          {nicknameOwner && (
            <FieldDescription className="text-destructive">
              Ese nickname ya lo usa {nicknameOwner.name}. Elige otro.
            </FieldDescription>
          )}
        </Field>
        <div className="flex gap-2">
          <Button type="submit" loading={isPending} disabled={nicknameOwner !== null}>
            {submitLabel}
          </Button>
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel}>
              Cancelar
            </Button>
          )}
        </div>
      </FieldGroup>
    </form>
  )

  if (variant === "plain") {
    return form
  }

  return (
    <Card className={cn("w-full max-w-md", className)}>
      <CardHeader>
        <CardTitle>Nuevo jugador</CardTitle>
        <CardDescription>Completa los datos para agregar un jugador.</CardDescription>
      </CardHeader>
      <CardContent>{form}</CardContent>
    </Card>
  )
}
