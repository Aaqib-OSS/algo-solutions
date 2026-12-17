# Problem: Count Integers with Even Number of Digits
# Source: https://leetcode.com/problems/find-numbers-with-even-number-of-digits/
# Difficulty: Easy
# Topic: Array / Math
# Note: Converts each integer to a string and counts it when the digit length is even.

n = int(input('Enter the number of integers: '))
arr = map(int, input("Enter the integers: ").split()[:n])
c = 0
for num in arr:
    if len(str(num)) % 2 == 0:
        c += 1
print(f"Count of integers with an even number of digits: {c}")
