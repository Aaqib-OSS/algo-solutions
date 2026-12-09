# Problem: Sort an array containing 0s, 1s and 2s
# Source: https://www.geeksforgeeks.org/dsa/sort-an-array-of-0s-1s-and-2s/
# Difficulty: Medium
# Note: Sort the values in ascending order and cover edge cases with assertions.

def sort012(arr):
    """Return the values of ``arr`` sorted in ascending order (0s, then 1s, then 2s)."""
    res = []
    for i in range(3):
        res += [i] * arr.count(i)
    return res
