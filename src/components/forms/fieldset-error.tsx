/**
 * Erro de um grupo de caixas de seleção (`fieldset`): o grupo não tem um campo único para receber
 * `aria-invalid`, então o próprio erro é anunciado (`role="alert"`) e recebe o foco de
 * `useFocusFirstError` (`data-form-message`). Ligue-o ao `fieldset` por `aria-describedby`.
 */
export function FieldsetError({
  id,
  message,
}: {
  id: string;
  message: string;
}) {
  return (
    <p
      id={id}
      role="alert"
      tabIndex={-1}
      data-form-message
      className="text-destructive focus-visible:ring-destructive/30 rounded-sm text-sm outline-none focus-visible:ring-3"
    >
      {message}
    </p>
  );
}
