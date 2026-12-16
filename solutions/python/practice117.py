# Problem: Smallest Even Multiple
# Source: https://leetcode.com/problems/smallest-even-multiple/
# Difficulty: Easy
# Topic: Math, Number Theory
# Note: Increments an integer counter starting from 1 until finding the first number divisible by both 2 and n.
# Time Complexity: O(n) where n is the input integer (checks up to 2n iterations).

n = int(input("Enter a positive integer: "))

i = 1
res = None
while True:
    if i % 2 == 0 and i % n == 0:
        res = i
        break
    i += 1
print(f"Result: {res}")