// Problem: Maximum Subarray
// Source: https://leetcode.com/problems/maximum-subarray/
// Topic: Dynamic Programming, Kadane's Algorithm
// Difficulty: Medium

function maxSubArray(nums) {
  if (!nums.length) return 0;

  let maxSum = nums[0];
  let currentSum = nums[0];

  for (let i = 1; i < nums.length; i++) {
    currentSum = Math.max(nums[i], currentSum + nums[i]);
    maxSum = Math.max(currentSum, maxSum);
  }

  return maxSum;
}

module.exports = { maxSubArray };