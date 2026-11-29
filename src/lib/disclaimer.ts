/**
 * Footer disclaimer built from exams.yaml, so adding an exam from another vendor needs no
 * code change. For AZ-900 alone it yields exactly the text required by the spec:
 * "Not affiliated with or endorsed by Microsoft. Azure and AZ-900 are trademarks of Microsoft Corporation."
 */
export interface DisclaimerSource {
  vendor: string;
  trademarkNotice: string;
}

function joinNames(names: string[]): string {
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} or ${names.at(-1)}`;
}

export function composeDisclaimer(exams: readonly DisclaimerSource[]): string {
  const vendors = [...new Set(exams.map((e) => e.vendor))];
  const notices = [...new Set(exams.map((e) => e.trademarkNotice.trim()))];
  return [`Not affiliated with or endorsed by ${joinNames(vendors)}.`, ...notices].join(' ');
}
