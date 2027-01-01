const assert = require("assert");
const { getMaxTwice } = require("../../solutions/javascript/practice61");

assert.strictEqual(getMaxTwice([3, 6, 1, 0]), 1);
assert.strictEqual(getMaxTwice([1, 2, 3, 4]), -1);
assert.strictEqual(getMaxTwice([10, 2, 3, 1]), 0);
assert.strictEqual(getMaxTwice([1, 2, 3, 8]), 3);
assert.strictEqual(getMaxTwice([5, 5, 1]), -1);
assert.strictEqual(getMaxTwice([10]), -1);
assert.strictEqual(getMaxTwice([2, 4]), 1);
assert.strictEqual(getMaxTwice([2, 3]), -1);