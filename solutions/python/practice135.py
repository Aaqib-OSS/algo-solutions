# Problem: Remove Duplicates from Sorted Array
# Source: https://leetcode.com/problems/remove-duplicates-from-sorted-array/
# Difficulty: Easy
# Topic: Array / Hash Set
# Note: Converts the array to a set to drop duplicates, then returns how many distinct values remain.

def remove_duplicates(arr):
    """Return the number of distinct values in a sorted array."""
    return len(set(arr))

print(remove_duplicates([1, 1, 2]))
print(remove_duplicates([0, 0, 1, 1, 1, 2, 2, 3, 3, 4]))
