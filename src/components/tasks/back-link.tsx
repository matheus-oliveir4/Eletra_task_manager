import { ArrowLeft } from "lucide-react";
import Link from "next/link";

/** Link de volta (projeto, lista de tarefas ou tarefa principal), comum às páginas de tarefas. */
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="text-muted-foreground hover:text-foreground inline-flex w-fit max-w-full items-center gap-1 text-sm underline-offset-4 hover:underline"
    >
      <ArrowLeft className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{label}</span>
    </Link>
  );
}
