import { SetPasswordForm } from "@/components/auth/set-password-form";
import { InvalidLink } from "@/components/feedback/invalid-link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { accessLinkArgsSchema } from "@/lib/validation/users";
import { acceptAccessLinkAction } from "@/server/auth/actions";
import { getAccessLinkForToken } from "@/server/users/access-links";

type Props = {
  purpose: "INVITE" | "PASSWORD_RESET";
  rawToken: string;
  title: string;
  submitLabel: string;
};

/** Página de token (convite ou redefinição): valida o token antes de consultar o banco. */
export async function AccessLinkPage({
  purpose,
  rawToken,
  title,
  submitLabel,
}: Props) {
  const tokenParsed = accessLinkArgsSchema.shape.token.safeParse(rawToken);
  if (!tokenParsed.success) return <InvalidLink />;
  const token = tokenParsed.data;
  const link = await getAccessLinkForToken(token, purpose);
  if (!link) return <InvalidLink />;
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="font-display text-2xl">{title}</h1>
        </CardTitle>
        <CardDescription>
          {link.name}
          {link.matricula ? (
            <>
              {" "}
              · matrícula <span className="tabular-nums">{link.matricula}</span>
            </>
          ) : null}
          . Defina sua senha para entrar.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <SetPasswordForm
          action={acceptAccessLinkAction.bind(null, purpose, token)}
          submitLabel={submitLabel}
        />
      </CardContent>
    </Card>
  );
}
