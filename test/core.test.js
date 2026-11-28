import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PrecisionBucket } from '../src/index.js';

test('constructor validates interval', () => {
  assert.throws(() => new PrecisionBucket({ interval: 0 }), /interval must be a positive finite number/);
  assert.throws(() => new PrecisionBucket({ interval: -1 }), /interval must be a positive finite number/);
  assert.throws(() => new PrecisionBucket({ interval: NaN }), /interval must be a positive finite number/);
  assert.throws(() => new PrecisionBucket({ interval: Infinity }), /interval must be a positive finite number/);
});

test('constructor validates windowSize', () => {
  assert.throws(() => new PrecisionBucket({ windowSize: 0 }), /windowSize must be a positive integer/);
  assert.throws(() => new PrecisionBucket({ windowSize: -5 }), /windowSize must be a positive integer/);
  assert.throws(() => new PrecisionBucket({ windowSize: 1.5 }), /windowSize must be a positive integer/);
});

test('constructor validates clock', () => {
  assert.throws(() => new PrecisionBucket({ clock: 123 }), /clock must be a function/);
});

test('add validates input', () => {
  const pb = new PrecisionBucket();
  assert.throws(() => pb.add(-1), /elapsed milliseconds must be a non-negative finite number/);
  assert.throws(() => pb.add(NaN), /elapsed milliseconds must be a non-negative finite number/);
  assert.throws(() => pb.add(Infinity), /elapsed milliseconds must be a non-negative finite number/);
});

test('add and count', () => {
  const pb = new PrecisionBucket({ interval: 10, windowSize: 5 });
  assert.equal(pb.count, 0);
  pb.add(5);
  assert.equal(pb.count, 1);
  pb.add(15);
  assert.equal(pb.count, 2);
  pb.add(25);
  assert.equal(pb.count, 3);
  pb.add(35);
  assert.equal(pb.count, 4);
  pb.add(45);
  assert.equal(pb.count, 5);
  pb.add(55); // should evict 5
  assert.equal(pb.count, 5);
});

test('buckets returns correct grouping', () => {
  const pb = new PrecisionBucket({ interval: 10 });
  pb.add(5);
  pb.add(15);
  pb.add(25);
  pb.add(25);
  const b = pb.buckets();
  assert.deepEqual(b, { '0': 1, '1': 1, '2': 2 });
});

test('buckets after eviction', () => {
  const pb = new PrecisionBucket({ interval: 10, windowSize: 3 });
  pb.add(5);   // bucket 0
  pb.add(15);  // bucket 1
  pb.add(25);  // bucket 2
  pb.add(35);  // bucket 3, evicts 5
  const b = pb.buckets();
  assert.deepEqual(b, { '1': 1, '2': 1, '3': 1 });
});

test('percentile returns null for empty', () => {
  const pb = new PrecisionBucket();
  assert.equal(pb.percentile(50), null);
});

test('percentile validates input', () => {
  const pb = new PrecisionBucket();
  assert.throws(() => pb.percentile(-1), /percentile must be a finite number between 0 and 100/);
  assert.throws(() => pb.percentile(101), /percentile must be a finite number between 0 and 100/);
  assert.throws(() => pb.percentile(NaN), /percentile must be a finite number between 0 and 100/);
  assert.throws(() => pb.percentile(Infinity), /percentile must be a finite number between 0 and 100/);
});

test('percentile simple', () => {
  const pb = new PrecisionBucket({ interval: 1 });
  pb.add(10);
  pb.add(20);
  pb.add(30);
  pb.add(40);
  pb.add(50);
  assert.equal(pb.percentile(0), 10);
  assert.equal(pb.percentile(50), 30);
  assert.equal(pb.percentile(100), 50);
});

test('percentile nearest-rank', () => {
  const pb = new PrecisionBucket({ interval: 1 });
  pb.add(1);
  pb.add(2);
  pb.add(3);
  pb.add(4);
  assert.equal(pb.percentile(25), 1);
  assert.equal(pb.percentile(50), 2);
  assert.equal(pb.percentile(75), 3);
  assert.equal(pb.percentile(100), 4);
});

test('percentile with window eviction', () => {
  const pb = new PrecisionBucket({ interval: 1, windowSize: 3 });
  pb.add(10);
  pb.add(20);
  pb.add(30);
  pb.add(40); // evicts 10
  assert.equal(pb.percentile(0), 20);
  assert.equal(pb.percentile(50), 30);
  assert.equal(pb.percentile(100), 40);
});

test('reset clears everything', () => {
  const pb = new PrecisionBucket({ interval: 10 });
  pb.add(5);
  pb.add(15);
  pb.reset();
  assert.equal(pb.count, 0);
  assert.deepEqual(pb.buckets(), {});
  assert.equal(pb.percentile(50), null);
});

test('clock is used for timestamps', () => {
  let now = 1000;
  const clock = () => now;
  const pb = new PrecisionBucket({ interval: 1, clock });
  now = 2000;
  pb.add(5);
  // The clock is not used for bucketing by elapsed ms, but we verify it was accepted.
  assert.equal(pb.count, 1);
});

test('large interval', () => {
  const pb = new PrecisionBucket({ interval: 1000 });
  pb.add(0);
  pb.add(999);
  pb.add(1000);
  pb.add(1999);
  assert.deepEqual(pb.buckets(), { '0': 2, '1': 2 });
  assert.equal(pb.percentile(50), 999);
});

test('fractional interval', () => {
  const pb = new PrecisionBucket({ interval: 0.5 });
  pb.add(0.1);
  pb.add(0.6);
  pb.add(1.1);
  assert.deepEqual(pb.buckets(), { '0': 1, '1': 1, '2': 1 });
  assert.equal(pb.percentile(50), 0.6);
});
