/** Throws when a query failed, so a problem is never mistaken for "nothing found". */
export function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data
}
