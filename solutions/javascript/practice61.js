// Problem: Largest Number At Least Twice of Others
// Source: https://leetcode.com/problems/largest-number-at-least-twice-of-others/
// Difficulty: Easy
// Topic: Array
// Note: Returns the index of the largest element if it is at least twice every other element, otherwise returns -1.

/**
 * Returns the index of the largest element if it is at least twice all others, else -1.
 * @param {number[]} arr
 * @returns {number}
 */
function getMaxTwice(arr) {
  if (arr.length <= 1) {
    return -1;
  }

  let maxIndex = 0;
  let maxValue = arr[0];

  for (let i = 1; i < arr.length; i++) {
    if (arr[i] > maxValue) {
      maxValue = arr[i];
      maxIndex = i;
    }
  }

  for (let i = 0; i < arr.length; i++) {
    if (i !== maxIndex && arr[i] * 2 > maxValue) {
      return -1;
    }
  }

  return maxIndex;
}

module.exports = { getMaxTwice };