// Problem: Longest Substring Without Repeating Characters
// Source: https://leetcode.com/problems/longest-substring-without-repeating-characters/
// Topic: Sliding window, hash map
// Difficulty: Medium

function lengthOfLongestSubstring(s) {
  const lastSeen = new Map();
  let start = 0;
  let index = 0;
  let longest = 0;

  for (const char of s) {
    // An occurrence outside the current window must not move start backward.
    if (lastSeen.has(char)) {
      start = Math.max(start, lastSeen.get(char) + 1);
    }
    lastSeen.set(char, index);
    longest = Math.max(longest, index - start + 1);
    index++;
  }
  return longest;
}

module.exports = { lengthOfLongestSubstring };
