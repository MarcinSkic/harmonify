import type { ZodError } from 'zod'

/** The first problem of a failed parse as "path: message" — one line a toast can show. */
export function describeFirstIssue(error: ZodError): string {
  const [issue] = error.issues
  const path = issue.path.join('.')
  return path
    ? `${path}: ${issue.message}`
    : issue.message
}
