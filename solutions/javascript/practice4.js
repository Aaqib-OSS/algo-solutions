// Problem: Group Anagrams
// Source: https://leetcode.com/problems/group-anagrams/
// Difficulty: Medium
// Topic: Hash Table, String
// Status: ✅ Done

function groupAnagrams(strs) {
  const groups = new Map();

  for (const str of strs) {
    const key = str.split("").sort().join("");

    if (!groups.has(key)) {
      groups.set(key, [str]);
    } else {
      groups.get(key).push(str);
    }
  }

  return Array.from(groups.values());
}

