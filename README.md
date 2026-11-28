# ts-timer-precision-bucket

Groups elapsed milliseconds into buckets aligned to a configurable interval so that percentile calculations can be performed over a rolling window.

## Usage

```js
import { PrecisionBucket } from './src/index.js';

const pb = new PrecisionBucket({ interval: 10, windowSize: 100 });
pb.add(5);
pb.add(15);
pb.add(25);

console.log(pb.buckets()); // { '0': 1, '1': 1, '2': 1 }
console.log(pb.percentile(50)); // 15
console.log(pb.count); // 3
```

## Why this exists

When measuring latency, you often want percentiles over a recent window rather than all time. Bucketing samples by a fixed interval (e.g. 10 ms) lets you cheaply discard old data and recompute percentiles without storing every raw timestamp forever. The trade-off is that percentiles are approximate: a sample is stored with its exact elapsed value, but the bucket index is used only for grouping and eviction. This library stores the exact values in a rolling window, so percentiles are exact for the window, but memory is bounded by `windowSize`. The `interval` controls bucket granularity and therefore the resolution of the `buckets()` histogram, not the percentile accuracy.

## Edge cases

- `interval` must be positive; fractional intervals are allowed and bucket indices are `Math.floor(ms / interval)`.
- `windowSize` must be a positive integer. When exceeded, the oldest samples are evicted first (FIFO).
- `percentile(p)` uses the nearest-rank method: index = `ceil(p/100 * n) - 1`, clamped to `[0, n-1]`. For an empty window it returns `null`.
- The `clock` option is accepted but not used for bucketing or eviction; it is reserved for future time-aware features. Passing a fake clock in tests is supported but currently has no effect on behaviour.
