import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export default function AuthLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="bg-muted/40 relative flex min-h-dvh flex-col items-center justify-center px-4 py-10">
      <header className="absolute top-3 right-3">
        <ThemeToggle />
      </header>
      <main
        id="conteudo"
        tabIndex={-1}
        className="w-full max-w-sm outline-none"
      >
        <div className="mb-8 flex justify-center">
          <Logo className="h-auto w-36" preload />
        </div>
        {children}
      </main>
    </div>
  );
}
