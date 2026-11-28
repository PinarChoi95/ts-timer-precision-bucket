const DEFAULT_OPTIONS = {
  interval: 1,
  windowSize: 1000,
};

export class PrecisionBucket {
  /**
   * @param {Object} [options]
   * @param {number} [options.interval=1] - Bucket interval in milliseconds. Must be > 0.
   * @param {number} [options.windowSize=1000] - Maximum number of samples to keep.
   * @param {() => number} [options.clock=Date.now] - Clock function for timestamps.
   */
  constructor(options = {}) {
    const { interval = 1, windowSize = 1000, clock = Date.now } = options;
    if (!Number.isFinite(interval) || interval <= 0) {
      throw new TypeError('interval must be a positive finite number');
    }
    if (!Number.isInteger(windowSize) || windowSize <= 0) {
      throw new TypeError('windowSize must be a positive integer');
    }
    if (typeof clock !== 'function') {
      throw new TypeError('clock must be a function');
    }
    this._interval = interval;
    this._windowSize = windowSize;
    this._clock = clock;
    // Map from bucket index to array of samples in insertion order.
    // We use a Map to avoid sparse arrays and to allow O(1) deletion of empty buckets.
    this._buckets = new Map();
    // Total number of samples currently stored.
    this._count = 0;
    // Monotonic sequence number for insertion order (used for eviction).
    this._seq = 0;
    // Each sample: { bucketIndex, value, seq }
    this._samples = [];
  }

  /**
   * Add an elapsed time sample in milliseconds.
   * @param {number} ms
   * @throws {TypeError} if ms is not a non-negative finite number.
   */
  add(ms) {
    if (!Number.isFinite(ms) || ms < 0) {
      throw new TypeError('elapsed milliseconds must be a non-negative finite number');
    }
    const bucketIndex = Math.floor(ms / this._interval);
    const sample = { bucketIndex, value: ms, seq: this._seq++ };
    this._samples.push(sample);
    if (!this._buckets.has(bucketIndex)) {
      this._buckets.set(bucketIndex, []);
    }
    this._buckets.get(bucketIndex).push(sample);
    this._count++;
    this._evictIfNeeded();
  }

  /**
   * Remove oldest samples until count <= windowSize.
   * Also removes empty bucket arrays to keep the Map tidy.
   */
  _evictIfNeeded() {
    while (this._count > this._windowSize) {
      const oldest = this._samples.shift();
      if (!oldest) break; // should not happen
      const arr = this._buckets.get(oldest.bucketIndex);
      if (arr) {
        // Remove the specific sample by reference. Since samples are unique objects,
        // indexOf works and is O(n) per bucket, but buckets are typically small.
        const idx = arr.indexOf(oldest);
        if (idx !== -1) arr.splice(idx, 1);
        if (arr.length === 0) {
          this._buckets.delete(oldest.bucketIndex);
        }
      }
      this._count--;
    }
  }

  /**
   * Return the number of samples currently stored.
   * @returns {number}
   */
  get count() {
    return this._count;
  }

  /**
   * Compute a percentile over all samples in the rolling window.
   * @param {number} p - Percentile between 0 and 100 inclusive.
   * @returns {number|null} The percentile value, or null if no samples.
   * @throws {TypeError} if p is not a finite number between 0 and 100.
   */
  percentile(p) {
    if (!Number.isFinite(p) || p < 0 || p > 100) {
      throw new TypeError('percentile must be a finite number between 0 and 100');
    }
    if (this._count === 0) return null;
    const sorted = this._samples.map(s => s.value).sort((a, b) => a - b);
    // Nearest-rank method: index = ceil(p/100 * n) - 1, clamped to [0, n-1].
    const n = sorted.length;
    const rank = Math.ceil((p / 100) * n);
    const idx = Math.min(Math.max(rank - 1, 0), n - 1);
    return sorted[idx];
  }

  /**
   * Return an object mapping bucket index to count of samples in that bucket.
   * The returned object is a plain object with string keys.
   * @returns {Object<string, number>}
   */
  buckets() {
    const result = {};
    for (const [bucketIndex, arr] of this._buckets) {
      result[bucketIndex] = arr.length;
    }
    return result;
  }

  /**
   * Reset the bucket to empty.
   */
  reset() {
    this._buckets.clear();
    this._samples = [];
    this._count = 0;
    this._seq = 0;
  }
}
