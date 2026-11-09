import Link from "next/link";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function InvalidLink() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h1 className="font-display text-xl">Link indisponível</h1>
        </CardTitle>
        <CardDescription>
          Este link é inválido, já foi usado ou expirou. Peça um novo link ao
          administrador.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button asChild variant="secondary">
          <Link href="/login">Ir para o login</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
