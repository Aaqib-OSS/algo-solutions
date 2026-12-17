# Problem: Clear Digits
# Source: https://leetcode.com/problems/clear-digits/
# Difficulty: Easy
# Topic: Stack / String
# Note: Scans left to right with a list as a stack; a digit pops the last kept character instead of being kept itself.

s = input("Enter the string: ")

arr = []

for i in range(len(s)):
    if s[i].isdigit() and arr:
        arr.pop()
    else:
        arr.append(s[i])

print(''.join(arr))
