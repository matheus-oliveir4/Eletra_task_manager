"use client";

import { LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { signOutAction } from "@/server/auth/actions";

export function UserMenu({
  name,
  matricula,
  roleLabel,
}: {
  name: string;
  matricula: string | null;
  roleLabel: string;
}) {
  const initials = name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          className="gap-2 px-2"
          aria-label={`${initials} ${name} — menu do usuário`}
        >
          <span
            className="bg-primary text-primary-foreground grid size-8 place-items-center rounded-full text-xs font-semibold"
            aria-hidden
          >
            {initials}
          </span>{" "}
          <span className="hidden max-w-40 truncate text-sm sm:inline">
            {name}
          </span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="grid">
          <span className="truncate">{name}</span>
          <span className="text-muted-foreground text-xs font-normal">
            {roleLabel}
            {matricula ? (
              <>
                {" "}
                · <span className="tabular-nums">{matricula}</span>
              </>
            ) : null}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/perfil">
            <UserRound className="size-4" aria-hidden /> Meu perfil
          </Link>
        </DropdownMenuItem>
        <form action={signOutAction}>
          {/* preventDefault no onSelect evita que o menu desmonte o form antes do envio. */}
          <DropdownMenuItem asChild onSelect={(e) => e.preventDefault()}>
            <button type="submit" className="w-full">
              <LogOut className="size-4" aria-hidden /> Sair
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
