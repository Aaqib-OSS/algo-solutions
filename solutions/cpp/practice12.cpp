// Problem: Maximum Subarray
// Source: https://leetcode.com/problems/maximum-subarray/
// Difficulty: Medium
// Topic: Array, Dynamic Programming

#include <algorithm>
#include <vector>

// Return the maximum sum of a contiguous, non-empty subarray.
int maxSubArray(const std::vector<int>& nums)
{
    if (nums.empty())
    {
        return 0;
    }

    int current_sum = nums[0];
    int max_sum = nums[0];

    for (std::size_t i = 1; i < nums.size(); ++i)
    {
        current_sum = std::max(nums[i], current_sum + nums[i]);
        max_sum = std::max(max_sum, current_sum);
    }

    return max_sum;
}

int main()
{
    return 0;
}