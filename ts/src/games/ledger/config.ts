import type { GameConfig } from '../../engine/types';

const config: GameConfig = {
  gameId: 'ledger',
  order: 140,
  source: { kind: 'example', slug: 'ledger' },
  label: 'Ledger',
  description: 'A Dutch-auction trading and appraisal simulator — compounding debt, a volatile resale market, and soft lockout consequences for missed payments.',
  color: '#06b6d4',
  status: 'external',
  arcadeSection: 'featured',
  genre: 'economic-precarity',
  tags: ['dutch-auction', 'debt-mechanics'],
  embedUrl: '/arcade/ledger/',
};

export default config;
