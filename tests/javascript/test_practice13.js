const assert = require("assert");
const { maxArea } = require("../../solutions/javascript/practice13");

const cases = [
  [[1, 1], 1],
  [[0, 0, 0], 0],
  [[4, 4, 4], 8],
  [[1, 2, 3, 4, 5], 6],
  [[5, 4, 3, 2, 1], 6],
  [[1, 9, 1, 9, 1], 18],
  [[1, 8, 6, 2, 5, 4, 8, 3, 7], 49],
];

for (const [heights, expected] of cases) {
  assert.strictEqual(maxArea(heights), expected, JSON.stringify(heights));
}
