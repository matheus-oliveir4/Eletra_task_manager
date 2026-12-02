export type FieldErrors = Record<string, string[] | undefined>;
export type ConflictInfo = { by: string | null; at: string | null };

/** Tarefa que aguarda a editada e começa antes do novo vencimento (D24). */
export type AffectedTask = { number: number; title: string; startDate: string };

export type FormState<T = unknown> =
  | { status: "idle" }
  | { status: "success"; message: string; data?: T }
  | {
      /** Nada foi gravado: a tela mostra `affected` e reenvia com a confirmação. */
      status: "needs_confirmation";
      message: string;
      affected: AffectedTask[];
      values?: Record<string, string>;
    }
  | {
      status: "error";
      message: string;
      fieldErrors?: FieldErrors;
      values?: Record<string, string>;
      conflict?: ConflictInfo;
    };

export const IDLE_STATE: FormState<never> = { status: "idle" };
