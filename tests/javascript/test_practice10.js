const assert = require("assert");
const { lengthOfLongestSubstring } = require("../../solutions/javascript/practice10");

const cases = [
  ["", 0],
  ["abcabcbb", 3],
  ["bbbbb", 1],
  ["pwwkew", 3],
  ["abba", 2],
  ["dvdf", 3],
  ["a b!", 4],
  ["😀a😀", 2],
];

for (const [input, expected] of cases) {
  assert.strictEqual(lengthOfLongestSubstring(input), expected, input);
}
