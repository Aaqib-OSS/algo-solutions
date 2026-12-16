// Problem: Container With Most Water
// Source: https://leetcode.com/problems/container-with-most-water/
// Difficulty: Medium
// Topic: Array, Two Pointers
// Time: O(n), Space: O(1)

export function maxArea(height: number[]): number {
  let left = 0;
  let right = height.length - 1;
  let best = 0;

  while (left < right) {
    const width = right - left;
    best = Math.max(best, width * Math.min(height[left], height[right]));

    // Keeping the shorter wall can only shrink the width at the same height limit.
    if (height[left] < height[right]) {
      left++;
    } else {
      right--;
    }
  }
  return best;
}
