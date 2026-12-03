import postgres, { type Sql } from "postgres"

export function conectar(url: string): Sql {
  return postgres(url, { max: 5, onnotice: () => {} })
}
