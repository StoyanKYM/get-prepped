/** Display name of an exam: its `code` from exams.yaml, or the id in upper case. */
export function examCode(exam: { id: string; code?: string | undefined }): string {
  return exam.code ?? exam.id.toUpperCase();
}
