import fs from 'node:fs'
import path from 'node:path'
import { PGlite } from '@electric-sql/pglite'

type Row = Record<string, unknown>
const quote = (name: string) => `"${name.trim()}"`

/** Runs the real migrations in an in-memory Postgres, stopping before the one named. */
export async function openDatabase(before = 'z') {
  const db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create role service_role;
    create publication supabase_realtime;`)
  const folder = path.resolve('supabase/migrations')
  for (const file of fs.readdirSync(folder).sort().filter((name) => name < before)) {
    await db.exec(fs.readFileSync(path.join(folder, file), 'utf8'))
  }
  return db
}

/** The part of the Supabase client the endpoints use, running on the database above. */
export function createClient(db: PGlite) {
  return { from: (table: string) => new Query(db, table) }
}

class Query implements PromiseLike<{ data: never; error: never }> {
  private db: PGlite
  private table: string
  private verb: 'select' | 'insert' | 'update' | 'delete' = 'select'
  private columns = ''
  private row: Row = {}
  private added: Row[] = []
  private conflict = ''
  private where: string[] = []
  private values: unknown[] = []
  private tail = ''
  private rows: 'many' | 'one' | 'maybe' = 'many'

  constructor(db: PGlite, table: string) {
    this.db = db
    this.table = table
  }
  private add(value: unknown) {
    this.values.push(value)
    return `$${this.values.length}`
  }
  select(columns = '*') {
    this.columns = columns === '*' ? '*' : columns.split(',').map(quote).join(', ')
    return this
  }
  insert(rows: Row | Row[]) {
    this.verb = 'insert'
    this.added = [rows].flat()
    return this
  }
  delete() {
    this.verb = 'delete'
    return this
  }
  upsert(rows: Row | Row[], options: { onConflict: string; ignoreDuplicates?: boolean }) {
    const target = options.onConflict.split(',').map(quote).join(', ')
    const sets = Object.keys([rows].flat()[0]).map((name) => `${quote(name)} = excluded.${quote(name)}`).join(', ')
    this.conflict = ` on conflict (${target}) do ${options.ignoreDuplicates ? 'nothing' : `update set ${sets}`}`
    return this.insert(rows)
  }
  update(row: Row) {
    this.verb = 'update'
    this.row = row
    return this
  }
  eq(column: string, value: unknown) {
    this.where.push(`${quote(column)} = ${this.add(value)}`)
    return this
  }
  neq(column: string, value: unknown) {
    this.where.push(`${quote(column)} <> ${this.add(value)}`)
    return this
  }
  lt(column: string, value: unknown) {
    this.where.push(`${quote(column)} < ${this.add(value)}`)
    return this
  }
  lte(column: string, value: unknown) {
    this.where.push(`${quote(column)} <= ${this.add(value)}`)
    return this
  }
  ilike(column: string, value: string) {
    this.where.push(`${quote(column)} ilike ${this.add(value)}`)
    return this
  }
  in(column: string, options: unknown[]) {
    this.where.push(`${quote(column)} in (${options.map((option) => this.add(option)).join(', ')})`)
    return this
  }
  is(column: string) {
    this.where.push(`${quote(column)} is null`)
    return this
  }
  not(column: string) {
    this.where.push(`${quote(column)} is not null`)
    return this
  }
  order(column: string, options: { ascending: boolean }) {
    this.tail += ` order by ${quote(column)} ${options.ascending ? 'asc' : 'desc'}`
    return this
  }
  limit(count: number) {
    this.tail += ` limit ${count}`
    return this
  }
  single() {
    this.rows = 'one'
    return this
  }
  maybeSingle() {
    this.rows = 'maybe'
    return this
  }

  private async run() {
    const returning = this.columns ? ` returning ${this.columns}` : ''
    const where = () => (this.where.length ? ` where ${this.where.join(' and ')}` : '')
    const names = Object.keys(this.row)
    let sql: string
    if (this.verb === 'insert') {
      const columns = Object.keys(this.added[0])
      const marks = this.added.map((row) => `(${columns.map((name) => this.add(row[name])).join(', ')})`)
      sql = `insert into ${this.table} (${columns.map(quote).join(', ')}) values ${marks.join(', ')}${this.conflict}${returning}`
    } else if (this.verb === 'update') {
      const sets = names.map((name) => `${quote(name)} = ${this.add(this.row[name])}`)
      sql = `update ${this.table} set ${sets.join(', ')}${where()}${returning}`
    } else if (this.verb === 'delete') {
      sql = `delete from ${this.table}${where()}${returning}`
    } else {
      sql = `select ${this.columns || '*'} from ${this.table}${where()}${this.tail}`
    }
    try {
      const { rows } = await this.db.query(sql, this.values)
      if (this.rows === 'many') return { data: rows, error: null }
      if (rows.length === 1 || (this.rows === 'maybe' && rows.length === 0)) {
        return { data: rows[0] ?? null, error: null }
      }
      return { data: null, error: { message: `expected one row, got ${rows.length}`, code: 'PGRST116' } }
    } catch (error) {
      const { message, code } = error as { message: string; code: string }
      return { data: null, error: { message, code } }
    }
  }
  then<A, B>(
    done?: ((value: { data: never; error: never }) => A | PromiseLike<A>) | null,
    failed?: ((reason: unknown) => B | PromiseLike<B>) | null
  ) {
    return (this.run() as unknown as Promise<{ data: never; error: never }>).then(done, failed)
  }
}
