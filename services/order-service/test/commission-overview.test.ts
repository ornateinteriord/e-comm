import { describe, it, expect } from 'vitest';
import { buildProductWaterfalls } from '../src/controllers/commission-overview.controller.js';

describe('Order Service: buildProductWaterfalls (Commission Overview)', () => {
  it('computes MRP, discount, base price, GST, inward cost, and net margin accurately per item', () => {
    const productMaps = {
      byId: new Map<string, any>([
        [
          'prod-1',
          {
            _id: 'prod-1',
            sku: 'SKU-100',
            name: 'Gold Bracelet',
            pricing: {
              mrp: 200000, // ₹2000.00
              sellingPrice: 118000, // ₹1180.00
              baseSellingPrice: 100000, // ₹1000.00
              gstRate: 18,
              gstAmount: 18000, // ₹180.00
              inwardPrice: 78000, // ₹780.00
            },
          },
        ],
      ]),
      bySku: new Map<string, any>(),
    };

    const items = [
      {
        productId: 'prod-1',
        sku: 'SKU-100',
        name: 'Gold Bracelet',
        quantity: 2,
        unitMrp: 200000,
        unitSellingPrice: 118000,
        unitApplicablePrice: 118000,
        taxRate: 18,
        lineTotal: 236000,
      },
    ];

    const res = buildProductWaterfalls(items, productMaps);
    expect(res.products).toHaveLength(1);
    const p = res.products[0];

    expect(p.mrpRupees).toBe(2000);
    expect(p.unitApplicablePriceRupees).toBe(1180);
    expect(p.discountPerUnitRupees).toBe(820);
    expect(p.baseSellingPriceRupees).toBe(1000);
    expect(p.gstAmountPerUnitRupees).toBe(180);
    expect(p.inwardPriceRupees).toBe(780);
    expect(p.totalInwardCostRupees).toBe(1560);
    expect(p.marginPerUnitRupees).toBe(400); // ₹1180 - ₹780
    expect(p.totalItemMarginRupees).toBe(800); // ₹400 * 2
    expect(p.lineTotalRupees).toBe(2360);
    expect(res.totalMarginRupees).toBe(800);
  });

  it('clamps negative margins to 0 when selling price is below inward cost', () => {
    const productMaps = {
      byId: new Map(),
      bySku: new Map<string, any>([
        [
          'SKU-LOSS',
          {
            _id: 'prod-2',
            sku: 'SKU-LOSS',
            pricing: { inwardPrice: 150000 }, // ₹1500 inward
          },
        ],
      ]),
    };

    const res = buildProductWaterfalls(
      [
        {
          productId: 'prod-2',
          sku: 'SKU-LOSS',
          name: 'Clearance Item',
          quantity: 1,
          unitMrp: 180000,
          unitSellingPrice: 120000,
          unitApplicablePrice: 120000,
          lineTotal: 120000,
        },
      ],
      productMaps,
    );

    expect(res.products[0].marginPerUnitRupees).toBe(0);
    expect(res.totalMarginRupees).toBe(0);
  });
});

