/** Uma tentativa não reutiliza a matrícula já criada por uma tentativa anterior. */
export function matriculaForRetry(base: string, retry: number): string {
  if (!Number.isSafeInteger(retry) || retry < 0) {
    throw new RangeError("Número de tentativa E2E inválido.");
  }
  return `${base}R${retry}`;
}

/**
 * Opção de pessoa nos seletores ("Nome · MATRÍCULA"), pela matrícula exata: o nome se repete entre
 * tentativas, a matrícula não.
 */
export function personOption(matricula: string): RegExp {
  return new RegExp(`· ${matricula}(?![A-Za-z0-9])`);
}
