"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { Field } from "@/components/forms/field";
import { FormMessage } from "@/components/forms/form-message";
import { SubmitButton } from "@/components/forms/submit-button";
import { useFocusFirstError } from "@/components/forms/use-focus-first-error";
import { useHydrated } from "@/components/forms/use-hydrated";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { authClient } from "@/lib/auth-client";
import { IDLE_STATE } from "@/lib/form-state";
import { loginSchema } from "@/lib/validation/users";

type Errors = { matricula?: string[]; password?: string[] };

const MSG_RATE_LIMIT =
  "Muitas tentativas. Aguarde um minuto e tente novamente.";
const MSG_INVALID = "Matrícula ou senha inválidas.";
const MSG_GENERIC = "Não foi possível entrar agora. Tente novamente.";

function messageForStatus(status: number | undefined) {
  if (status === 429) return MSG_RATE_LIMIT;
  // Qualquer outro 4xx (inclusive conta bloqueada) fica igual a senha errada.
  if (status !== undefined && status >= 400 && status < 500) return MSG_INVALID;
  return MSG_GENERIC;
}

export function LoginForm({ passwordJustSet }: { passwordJustSet: boolean }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [failure, setFailure] = useState<object | null>(null);
  useFocusFirstError(formRef, failure);
  const hydrated = useHydrated();

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const parsed = loginSchema.safeParse(
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    if (!parsed.success) {
      setErrors(z.flattenError(parsed.error).fieldErrors);
      setFailure({});
      return;
    }
    setErrors({});
    setPending(true);
    let failureMessage: string | null = null;
    try {
      const { error } = await authClient.signIn.username({
        username: parsed.data.matricula,
        password: parsed.data.password,
      });
      if (error) failureMessage = messageForStatus(error.status);
    } catch {
      failureMessage = MSG_GENERIC;
    }
    if (failureMessage) {
      setPending(false);
      setMessage(failureMessage);
      setFailure({});
      return;
    }
    router.replace("/inicio");
    router.refresh();
  }

  return (
    <form
      ref={formRef}
      method="post"
      onSubmit={onSubmit}
      className="grid gap-4"
      noValidate
    >
      {passwordJustSet && !message ? (
        <Alert role="status">
          <AlertDescription>
            Senha definida. Entre com sua matrícula e a nova senha.
          </AlertDescription>
        </Alert>
      ) : null}
      <FormMessage
        state={message ? { status: "error", message } : IDLE_STATE}
      />
      <Field
        label="Matrícula"
        name="matricula"
        autoComplete="username"
        autoCapitalize="characters"
        required
        errors={errors.matricula}
      />
      <Field
        label="Senha"
        name="password"
        type="password"
        autoComplete="current-password"
        required
        errors={errors.password}
      />
      <SubmitButton
        pending={pending}
        pendingLabel="Entrando…"
        disabled={!hydrated}
      >
        Entrar
      </SubmitButton>
      <p className="text-muted-foreground text-sm">
        Esqueceu a senha? Peça um link de redefinição ao administrador.
      </p>
    </form>
  );
}
