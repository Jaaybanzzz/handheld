// node test.mjs — checks the d-pad's 8-way direction mapping.
import assert from 'node:assert/strict';
import { dirsFor } from './input.js';
assert.deepEqual(dirsFor(0, 0, 10), []);
assert.deepEqual(dirsFor(5, 0, 10), []);           // inside dead zone
assert.deepEqual(dirsFor(50, 0, 10), ['right']);
assert.deepEqual(dirsFor(0, 50, 10), ['down']);    // +y is down on screen
assert.deepEqual(dirsFor(-50, 0, 10), ['left']);
assert.deepEqual(dirsFor(0, -50, 10), ['up']);
assert.deepEqual(dirsFor(40, -40, 10), ['up', 'right']);
assert.deepEqual(dirsFor(-40, 40, 10), ['down', 'left']);
assert.deepEqual(dirsFor(50, -15, 10), ['right']);  // slightly off-axis stays a cardinal
console.log('d-pad ok');
