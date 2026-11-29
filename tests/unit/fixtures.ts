import type { QuestionCore } from '@/lib/types';

const base = {
  exam: 'az-900',
  domain: 'concepts',
  difficulty: 'easy' as const,
  references: [{ title: 'Docs', url: 'https://learn.microsoft.com/' }],
  tags: [],
  status: 'published' as const,
};

export const single: Extract<QuestionCore, { type: 'single' }> = {
  ...base,
  id: 'q-single',
  type: 'single',
  options: [
    { id: 'a', text: 'A' },
    { id: 'b', text: 'B' },
  ],
  correct: 'a',
};

export const multiple: Extract<QuestionCore, { type: 'multiple' }> = {
  ...base,
  id: 'q-multiple',
  type: 'multiple',
  options: [
    { id: 'a', text: 'A' },
    { id: 'b', text: 'B' },
    { id: 'c', text: 'C' },
    { id: 'd', text: 'D' },
  ],
  correct: ['a', 'b'],
  selectCount: 2,
};

export const categorize: Extract<QuestionCore, { type: 'categorize' }> = {
  ...base,
  id: 'q-cat',
  type: 'categorize',
  categories: [
    { id: 'iaas', text: 'IaaS' },
    { id: 'saas', text: 'SaaS' },
  ],
  items: [
    { id: 'vm', text: 'VM', category: 'iaas' },
    { id: 'mail', text: 'Mail', category: 'saas' },
  ],
};

export const matching: Extract<QuestionCore, { type: 'matching' }> = {
  ...base,
  id: 'q-match',
  type: 'matching',
  left: [
    { id: 'l1', text: 'L1' },
    { id: 'l2', text: 'L2' },
  ],
  right: [
    { id: 'r1', text: 'R1' },
    { id: 'r2', text: 'R2' },
    { id: 'r3', text: 'R3 (distractor)' },
  ],
  pairs: [
    ['l1', 'r1'],
    ['l2', 'r2'],
  ],
};

export const ordering: Extract<QuestionCore, { type: 'ordering' }> = {
  ...base,
  id: 'q-order',
  type: 'ordering',
  steps: [
    { id: 's1', text: 'First' },
    { id: 's2', text: 'Second' },
    { id: 's3', text: 'Third' },
    { id: 's4', text: 'Fourth' },
  ],
};

export const hotspot: Extract<QuestionCore, { type: 'hotspot' }> = {
  ...base,
  id: 'q-hot',
  type: 'hotspot',
  svg: 'diagrams/az-900/test.svg',
  zones: [
    { id: 'z1', label: 'Zone 1', shape: 'rect', coords: [0, 0, 10, 10] },
    { id: 'z2', label: 'Zone 2', shape: 'circle', coords: [50, 50, 5] },
    { id: 'z3', label: 'Zone 3', shape: 'rect', coords: [80, 80, 10, 10] },
  ],
  correct: ['z1', 'z2'],
};
