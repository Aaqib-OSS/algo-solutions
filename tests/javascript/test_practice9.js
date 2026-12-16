const assert = require("assert");
const { dailyTemperatures } = require("../../solutions/javascript/practice9");

const cases = [
  [[73, 74, 75, 71, 69, 72, 76, 73], [1, 1, 4, 2, 1, 1, 0, 0]],
  [[60, 60, 61], [2, 1, 0]],
  [[90, 80, 70], [0, 0, 0]],
  [[70, 71, 72], [1, 1, 0]],
  [[65], [0]],
];

for (const [temperatures, expected] of cases) {
  assert.deepStrictEqual(dailyTemperatures(temperatures), expected);
}
