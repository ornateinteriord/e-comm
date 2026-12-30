import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as initialDbMod from '../../../packages/db/src/index.js';

describe('@ornate/db ensureEcashIndexes', () => {
  beforeEach(() => {
    delete process.env.DISABLE_AUTO_INDEX;
  });

  it('skips existing Member_id unique index and ensures remaining e-cash indexes without conflict', async () => {
    const { ensureEcashIndexes, mongoose } = initialDbMod;

    const commCreateIndex = vi.fn().mockResolvedValue('ok');
    const vendorCreateIndex = vi.fn().mockResolvedValue('ok');
    const commListIndexes = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue([{ name: '_id_', key: { _id: 1 } }]),
    }));
    const vendorListIndexes = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue([
        { name: '_id_', key: { _id: 1 } },
        { name: 'Member_id_1', key: { Member_id: 1 }, unique: true },
      ]),
    }));

    const mockClient = {
      db: vi.fn(() => ({
        collection: vi.fn((name: string) => {
          if (name === 'commission_tbl') {
            return { listIndexes: commListIndexes, createIndex: commCreateIndex };
          }
          return { listIndexes: vendorListIndexes, createIndex: vendorCreateIndex };
        }),
      })),
    };

    const conn = mongoose.connection as unknown as {
      readyState: number;
      getClient: () => typeof mockClient;
    };
    const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
    const origGetClient = conn.getClient;

    Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
    conn.getClient = () => mockClient;

    try {
      await ensureEcashIndexes('e-cash');

      const vendorKeys = vendorCreateIndex.mock.calls.map(([key]) => Object.keys(key)[0]);
      expect(vendorKeys).not.toContain('Member_id');
      expect(vendorKeys).toEqual([
        'member_id',
        'member_code',
        'Member_Code',
        'mobileno',
        'email',
        'introducer',
        'sponsor_id',
      ]);
      expect(commCreateIndex).toHaveBeenCalledTimes(4);
    } finally {
      if (origReadyState) {
        Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
      } else {
        delete (mongoose.connection as unknown as { readyState?: number }).readyState;
      }
      conn.getClient = origGetClient;
    }
  });

  it('ignores code 86/85 index conflicts during createIndex and still completes remaining indexes', async () => {
    vi.resetModules();
    const dbMod = await import('../../../packages/db/src/index.js');
    const { ensureEcashIndexes, mongoose } = dbMod;

    const commCreateIndex = vi.fn().mockResolvedValue('ok');
    const vendorCreateIndex = vi.fn(async (key: Record<string, unknown>) => {
      if ('Member_id' in key) {
        throw Object.assign(new Error('IndexKeySpecsConflict'), {
          code: 86,
          codeName: 'IndexKeySpecsConflict',
        });
      }
      return 'ok';
    });

    const emptyList = vi.fn(() => ({
      toArray: vi.fn().mockResolvedValue([]),
    }));

    const mockClient = {
      db: vi.fn(() => ({
        collection: vi.fn((name: string) => ({
          listIndexes: emptyList,
          createIndex: name === 'commission_tbl' ? commCreateIndex : vendorCreateIndex,
        })),
      })),
    };

    const conn = mongoose.connection as unknown as {
      getClient: () => typeof mockClient;
    };
    const origReadyState = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
    const origGetClient = conn.getClient;

    Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
    conn.getClient = () => mockClient;

    try {
      await ensureEcashIndexes('e-cash');
      expect(vendorCreateIndex).toHaveBeenCalledTimes(8);
      expect(commCreateIndex).toHaveBeenCalledTimes(4);
    } finally {
      if (origReadyState) {
        Object.defineProperty(mongoose.connection, 'readyState', origReadyState);
      } else {
        delete (mongoose.connection as unknown as { readyState?: number }).readyState;
      }
      conn.getClient = origGetClient;
    }
  }, 15_000);
});
