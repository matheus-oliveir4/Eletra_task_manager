/** Letras sem acento, números, ponto, hífen e sublinhado; 3 a 30 caracteres. */
export const MATRICULA_REGEX = /^[A-Za-z0-9._-]{3,30}$/;

export function normalizeMatricula(raw: string): string {
  return raw.trim().toLowerCase();
}

export function displayMatricula(raw: string): string {
  return raw.trim().toUpperCase();
}

/** E-mail interno exigido pelo Better Auth. O domínio .invalid é reservado e nunca entrega mensagens. */
export function internalEmailFor(matricula: string): string {
  return `${normalizeMatricula(matricula)}@usuarios.invalid`;
}
