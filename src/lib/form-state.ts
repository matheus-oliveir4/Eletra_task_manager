export type FieldErrors = Record<string, string[] | undefined>;
export type ConflictInfo = { by: string | null; at: string | null };

export type FormState<T = unknown> =
  | { status: "idle" }
  | { status: "success"; message: string; data?: T }
  | {
      status: "error";
      message: string;
      fieldErrors?: FieldErrors;
      values?: Record<string, string>;
      conflict?: ConflictInfo;
    };

export const IDLE_STATE: FormState<never> = { status: "idle" };
