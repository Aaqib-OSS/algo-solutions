const assert = require("assert");
const { isAnagram } = require("../../solutions/javascript/practice8");

const cases = [
  ["anagram", "nagaram", true],
  ["rat", "car", false],
  ["aacc", "ccac", false],
  ["", "", true],
  ["a", "ab", false],
];

for (const [s, t, expected] of cases) {
  assert.strictEqual(
    isAnagram(s, t),
    expected,
    `isAnagram(${JSON.stringify(s)}, ${JSON.stringify(t)})`
  );
}

console.log("practice8 Valid Anagram: all cases passed");
