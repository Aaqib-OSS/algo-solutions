const assert = require("assert");
const { trap } = require("../../solutions/javascript/practice12");

const cases = [
  [[], 0],
  [[1], 0],
  [[1, 2, 3, 4], 0],
  [[4, 3, 2, 1], 0],
  [[3, 3, 3], 0],
  [[3, 0, 0, 3], 6],
  [[5, 0, 2], 2],
  [[2, 0, 5], 2],
  [[0, 1, 0, 2, 1, 0, 1, 3, 2, 1, 2, 1], 6],
  [[4, 2, 0, 3, 2, 5], 9],
];

for (const [height, expected] of cases) {
  assert.strictEqual(trap(height), expected, JSON.stringify(height));
}
