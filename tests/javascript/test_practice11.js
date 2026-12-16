
const assert = require("assert");
const { maxSubArray } = require("../../solutions/javascript/practice11");

const cases = [
  [[-2, 1, -3, 4, -1, 2, 1, -5, 4], 6],
  [[1], 1],
  [[5, 4, -1, 7, 8], 23],
  [[-1, -2, -3], -1],
  [[0, 0, 0], 0],
  [[-2, -1], -1],
  [[2, -1, 2, 3, -4], 6],
];

for (const [input, expected] of cases) {
  assert.strictEqual(maxSubArray(input), expected);
}

console.log("All Maximum Subarray tests passed!");
