import assert from "node:assert/strict";
import { maxArea } from "../../solutions/typescript/practice4.ts";

assert.equal(maxArea([1, 8, 6, 2, 5, 4, 8, 3, 7]), 49);
assert.equal(maxArea([1, 1]), 1);
assert.equal(maxArea([4, 0, 0, 4]), 12);
assert.equal(maxArea([0, 0, 0]), 0);
assert.equal(maxArea([1, 2, 3, 4, 5]), 6);
assert.equal(maxArea([5, 4, 3, 2, 1]), 6);
