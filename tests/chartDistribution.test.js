import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DISTRIBUTION_CATEGORIES,
  buildRequirementsDistribution,
} from '../src/utils/chartDistribution.js';

describe('chartDistribution (Requirements Distribution helper)', () => {
  it('computes exact totals, 1-decimal percentages, and fraction spans from counts', () => {
    const result = buildRequirementsDistribution({
      confirmed: 12,
      unclear: 3,
      missing: 2,
      rejected: 1,
      superseded: 1,
      needsReview: 4,
      deferred: 2,
    });

    // Donut total strictly sums the 5 primary chart categories (never double-counting)
    assert.equal(result.total, 19);
    assert.equal(result.nonZeroCount, 5);
    assert.equal(result.segments.length, DISTRIBUTION_CATEGORIES.length);

    const byKey = new Map(result.segments.map((seg) => [seg.key, seg]));
    assert.equal(byKey.get('confirmed').count, 12);
    assert.equal(byKey.get('confirmed').formattedPercentage, '63.2%');
    assert.equal(byKey.get('unclear').count, 3);
    assert.equal(byKey.get('unclear').formattedPercentage, '15.8%');
    assert.equal(byKey.get('missing').count, 2);
    assert.equal(byKey.get('missing').formattedPercentage, '10.5%');
    assert.equal(byKey.get('excluded').count, 1);
    assert.equal(byKey.get('excluded').formattedPercentage, '5.3%');
    assert.equal(byKey.get('superseded').count, 1);
    assert.equal(byKey.get('superseded').formattedPercentage, '5.3%');

    const last = result.segments[result.segments.length - 1];
    assert.ok(Math.abs(last.endFraction - 1) < 1e-9);
  });

  it('handles zero, empty, negative, and non-finite counts safely without NaN', () => {
    const empty = buildRequirementsDistribution({});
    assert.equal(empty.total, 0);
    assert.equal(empty.nonZeroCount, 0);
    for (const seg of empty.segments) {
      assert.equal(seg.count, 0);
      assert.equal(seg.percentage, 0);
      assert.equal(seg.formattedPercentage, '0.0%');
      assert.equal(seg.startFraction, 0);
      assert.equal(seg.endFraction, 0);
    }

    const malformed = buildRequirementsDistribution({
      confirmed: -5,
      unclear: Number.NaN,
      missing: 2,
      rejected: null,
      superseded: undefined,
    });
    assert.equal(malformed.total, 2);
    assert.equal(malformed.nonZeroCount, 1);
    assert.equal(malformed.segments.find((s) => s.key === 'missing').formattedPercentage, '100.0%');
  });

  it('updates percentages dynamically when counts change', () => {
    const balanced = buildRequirementsDistribution({
      confirmed: 5,
      unclear: 5,
      missing: 0,
      rejected: 0,
      superseded: 0,
    });
    assert.equal(balanced.total, 10);
    assert.equal(balanced.nonZeroCount, 2);
    assert.equal(balanced.segments[0].formattedPercentage, '50.0%');
    assert.equal(balanced.segments[1].formattedPercentage, '50.0%');
    assert.equal(balanced.segments[2].formattedPercentage, '0.0%');
  });
});
