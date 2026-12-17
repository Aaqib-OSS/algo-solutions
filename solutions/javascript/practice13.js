// Problem: Container With Most Water
// Source: https://leetcode.com/problems/container-with-most-water/
// Topic: Arrays, Two Pointers
// Difficulty: Medium

function maxArea(height) {
  let left = 0;
  let right = height.length - 1;
  let best = 0;

  while (left < right) {
    const width = right - left;
    const limit = Math.min(height[left], height[right]);
    best = Math.max(best, width * limit);

    // Keeping the shorter wall can only reduce the width without raising the limit.
    if (height[left] < height[right]) {
      left++;
    } else {
      right--;
    }
  }
  return best;
}

module.exports = { maxArea };
