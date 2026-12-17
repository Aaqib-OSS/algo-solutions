const assert = require("assert");
const { insert } = require("../../solutions/javascript/practice14");

const cases = [
  [[], [5, 7], [[5, 7]]],
  [[[1, 3], [6, 9]], [2, 5], [[1, 5], [6, 9]]],
  [[[1, 2], [3, 5], [6, 7], [8, 10], [12, 16]], [4, 8], [[1, 2], [3, 10], [12, 16]]],
  [[[3, 5], [8, 10]], [1, 2], [[1, 2], [3, 5], [8, 10]]],
  [[[1, 2], [3, 4]], [6, 8], [[1, 2], [3, 4], [6, 8]]],
  [[[1, 5]], [2, 3], [[1, 5]]],
  [[[2, 3], [5, 7]], [1, 10], [[1, 10]]],
];

for (const [intervals, newInterval, expected] of cases) {
  const copy = [...newInterval];
  assert.deepStrictEqual(insert(intervals, copy), expected);
  assert.deepStrictEqual(copy, newInterval);
}
