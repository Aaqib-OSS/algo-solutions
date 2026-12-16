// Problem: Daily Temperatures
// Source: https://leetcode.com/problems/daily-temperatures/
// Difficulty: Medium
// Topic: Array, Monotonic Stack
// Time: O(n), Space: O(n)

function dailyTemperatures(temperatures) {
  const waits = new Array(temperatures.length).fill(0);
  const pending = [];

  for (let day = 0; day < temperatures.length; day++) {
    // Equal temperatures stay on the stack until a strictly warmer day.
    while (pending.length && temperatures[day] > temperatures[pending[pending.length - 1]]) {
      const earlier = pending.pop();
      waits[earlier] = day - earlier;
    }
    pending.push(day);
  }
  return waits;
}

module.exports = { dailyTemperatures };
