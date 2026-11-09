/** Uma tentativa não reutiliza a matrícula já criada por uma tentativa anterior. */
export function matriculaForRetry(base: string, retry: number): string {
  if (!Number.isSafeInteger(retry) || retry < 0) {
    throw new RangeError("Número de tentativa E2E inválido.");
  }
  return `${base}R${retry}`;
}
