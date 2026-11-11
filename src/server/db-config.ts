import "server-only";

export type PoolConfigInput = {
  connectionString: string;
  max: number;
  /** PEM da CA do banco (certificado público, já normalizado por `env`). */
  ca?: string;
};

// Monta a configuração do PrismaPg. Sem CA, não cria a chave `ssl` (comportamento anterior).
export function buildPoolConfig({
  connectionString,
  max,
  ca,
}: PoolConfigInput) {
  return ca
    ? { connectionString, max, ssl: { ca } }
    : { connectionString, max };
}
