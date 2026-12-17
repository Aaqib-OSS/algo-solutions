# Problem: Find Strings Containing a Specific Character
# Source: https://leetcode.com/problems/find-words-containing-character/
# Difficulty: Easy
# Topic: Array / String
# Note: Reads the strings, then prints each one where the search character appears in it.

n = int(input('Enter the number of strings: '))
print(f'Enter {n} strings:')
arr = []
for _ in range(n):
    arr.append(input())

s = input('Enter the character to search for: ')
print(f"Strings containing the character '{s}'")
for word in arr:
    if s in word:
        print(word)
