// Problem: Valid Anagram
// Source: https://leetcode.com/problems/valid-anagram/
// Difficulty: Easy
// Topic: Hash Table, String
// Time: O(n), Space: O(n)

function isAnagram(s, t) {
  if (s.length !== t.length) {
    return false;
  }

  const counts = new Map();

  for (const char of s) {
    counts.set(char, (counts.get(char) || 0) + 1);
  }

  for (const char of t) {
    if (!counts.has(char)) {
      return false;
    }

    counts.set(char, counts.get(char) - 1);

    if (counts.get(char) === 0) {
      counts.delete(char);
    }
  }

  return counts.size === 0;
}

module.exports = { isAnagram };
