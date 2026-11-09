"use client";

import { CircleAlert, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { z } from "zod";
import { Field } from "@/components/forms/field";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";
import { loginSchema } from "@/lib/validation/users";

type Errors = { matricula?: string[]; password?: string[] };

export function LoginForm({ passwordJustSet }: { passwordJustSet: boolean }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage(null);
    const parsed = loginSchema.safeParse(
      Object.fromEntries(new FormData(event.currentTarget)),
    );
    if (!parsed.success) {
      setErrors(z.flattenError(parsed.error).fieldErrors);
      requestAnimationFrame(() =>
        formRef.current
          ?.querySelector<HTMLElement>('[aria-invalid="true"]')
          ?.focus(),
      );
      return;
    }
    setErrors({});
    setPending(true);
    const { error } = await authClient.signIn.username({
      username: parsed.data.matricula,
      password: parsed.data.password,
    });
    if (error) {
      setPending(false);
      setMessage(
        error.status === 429
          ? "Muitas tentativas. Aguarde um minuto e tente novamente."
          : "Matrícula ou senha inválidas.",
      );
      return;
    }
    router.replace("/inicio");
    router.refresh();
  }

  return (
    <form ref={formRef} onSubmit={onSubmit} className="grid gap-4" noValidate>
      {passwordJustSet && !message ? (
        <Alert role="status">
          <AlertDescription>
            Senha definida. Entre com sua matrícula e a nova senha.
          </AlertDescription>
        </Alert>
      ) : null}
      {message ? (
        <Alert variant="destructive" role="alert">
          <CircleAlert aria-hidden />
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      ) : null}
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
      <Button type="submit" disabled={pending}>
        {pending ? (
          <>
            <LoaderCircle
              className="size-4 motion-safe:animate-spin"
              aria-hidden
            />{" "}
            Entrando…
          </>
        ) : (
          "Entrar"
        )}
      </Button>
      <p className="text-muted-foreground text-sm">
        Esqueceu a senha? Peça um link de redefinição ao administrador.
      </p>
    </form>
  );
}
