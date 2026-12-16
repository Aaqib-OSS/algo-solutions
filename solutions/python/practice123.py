# Problem: 1000-digit Fibonacci Number
# Source: https://projecteuler.net/problem=25
# Difficulty: 5%
# Topic: Math, Iteration
# Note: Iterate Fibonacci numbers, using log10 to estimate the digit count, until reaching 1000 digits.
# Return the first 1000-digit fibonacci number index

a, b = 0, 1
from math import log10, ceil

i = 1
while ceil(log10(b)) < 1000:
    a, b = b, a + b
    i += 1
print(b)
print(f"\nIndex is: {i}")
print('Digit Count of "b":', len(str(b)))
