// problem : Running Sum of 1d Array
// source: https://leetcode.com/problems/running-sum-of-1d-array/
// Difficulty: Easy
// Topic: Array

#include <vector>
using namespace std;

vector<int> runningSum(const vector<int> &nums)
{
    int n = static_cast<int>(nums.size());
    vector<int> sum(n);
    if (nums.empty())
    {
        return {};
    }

    sum[0] = nums[0];
    for (int i = 1; i < n; i++)
    {
        sum[i] = sum[i - 1] + nums[i];
    }
    return sum;
}

int main()
{
    return 0;
}