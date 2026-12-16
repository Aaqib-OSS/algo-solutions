# Problem: Permutation Sequence
# Source: https://leetcode.com/problems/permutation-sequence/
# Difficulty: Hard
# Topic: Permutation, Enumeration
# Note: Generate all permutations of 1..n in order with itertools.permutations and return the k-th one.

from itertools import permutations
def kth_permutation(n, k):
    """Return the k-th permutation (1-indexed) of the numbers 1..n as a string."""
    perms = list(map("".join, permutations("".join(map(str, range(1, n + 1))))))
    return f'"{perms[k - 1]}"'

print(kth_permutation(3, 3))
print(kth_permutation(4, 9))
print(kth_permutation(3, 1))
