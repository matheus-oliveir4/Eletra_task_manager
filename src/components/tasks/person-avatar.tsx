import { initialsOf } from "@/lib/initials";

/** Iniciais ao lado do nome de quem responde pela tarefa; o nome em texto é o que o leitor de tela lê. */
export function PersonAvatar({ name }: { name: string }) {
  return (
    <span
      aria-hidden
      className="bg-accent text-accent-foreground grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold"
    >
      {initialsOf(name)}
    </span>
  );
}
