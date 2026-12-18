# Problem: Happy Number
# Source: https://leetcode.com/problems/happy-number/
# Difficulty: Easy
# Topic: Math
# Note: Hash-set cycle detection: repeatedly replaces n with the sum of the squares of its digits, returning False if a sum repeats and True once it reaches 1.

class Solution:
    def isHappy(self, n: int) -> bool:

        seen = set()

        while n != 1:
            sums = 0
            temp = n
            while temp > 0:
                sums += (temp % 10) ** 2
                temp //= 10
            if sums in seen:
                return False
            seen.add(sums)
            n = sums
        return True

s = Solution()
print(s.isHappy(19)) # True
print(s.isHappy(2)) # False
print(s.isHappy(7)) # True
