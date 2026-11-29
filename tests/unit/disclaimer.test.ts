import { describe, expect, it } from 'vitest';
import { composeDisclaimer } from '@/lib/disclaimer';

const az900 = { vendor: 'Microsoft', trademarkNotice: 'Azure and AZ-900 are trademarks of Microsoft Corporation.' };

describe('composeDisclaimer', () => {
  it('produces exactly the spec text for AZ-900', () => {
    expect(composeDisclaimer([az900])).toBe(
      'Not affiliated with or endorsed by Microsoft. Azure and AZ-900 are trademarks of Microsoft Corporation.',
    );
  });
  it('lists each vendor once and every trademark notice', () => {
    const ai900 = { vendor: 'Microsoft', trademarkNotice: 'Azure and AZ-900 are trademarks of Microsoft Corporation.' };
    const other = { vendor: 'Example Corp', trademarkNotice: 'EX-100 is a trademark of Example Corp.' };
    const third = { vendor: 'Third Ltd', trademarkNotice: 'T-1 is a trademark of Third Ltd.' };
    expect(composeDisclaimer([az900, ai900, other])).toBe(
      'Not affiliated with or endorsed by Microsoft or Example Corp. Azure and AZ-900 are trademarks of Microsoft Corporation. EX-100 is a trademark of Example Corp.',
    );
    expect(composeDisclaimer([az900, other, third])).toMatch(/^Not affiliated with or endorsed by Microsoft, Example Corp or Third Ltd\./);
  });
  it('handles no exams', () => {
    expect(composeDisclaimer([])).toBe('Not affiliated with or endorsed by .');
  });
});
