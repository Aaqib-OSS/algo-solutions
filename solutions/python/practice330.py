# Problem: Find the Difference of Two Arrays
# Source: https://leetcode.com/problems/find-the-difference-of-two-arrays/
# Difficulty: Easy
# Topic: Array
# Note: Set difference: deduplicates each array with set() and keeps values from the first that are absent from the second, and vice versa.

class Solution:
    def findDifference(self, nums1, nums2):
        return [[num for num in set(nums1) if num not in nums2], [num for num in set(nums2) if num not in nums1]]

s = Solution()
print(s.findDifference([1,2,3], [2,4,6])) # [[1,3], [4,6]]
print(s.findDifference([1,2,3,3], [1,1,2,2])) # [[3], []]
print(s.findDifference([1,2,3], [1,2,3])) # [[], []]
