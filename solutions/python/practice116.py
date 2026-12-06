# Problem: First Letter to Appear Twice
# Source: https://leetcode.com/problems/first-letter-to-appear-twice/
# Difficulty: Easy
# Note: Scan from left to right and stop at the first character whose count reaches two.

s = input('Enter a string: ')

dis = {}
res = None
for c in s:
    if c not in dis:
        dis[c] = 1
    else:
        dis[c] += 1
    
    if dis[c] == 2:
        res = c
        break
print(f"The first letter to appear twice is: {res}")