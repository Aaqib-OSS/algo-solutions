# Problem: Valid Parentheses
# Source: https://leetcode.com/problems/valid-parentheses/
# Difficulty: Easy
# Topic: Stack / String
# Note: Maps each closing bracket to its opening partner and uses a list to hold unmatched opening brackets.

def valid_parenthesis(s):
    """Return True if s contains only correctly matched and nested bracket pairs."""
    valid = {
        '}': '{',
        ']': '[',
        ')': '('
    }

    temp = []
    for c in s:
        if temp and c in valid and valid[c] in temp:
            temp.pop()
        else:
            temp.append(c)

    return not temp

print(valid_parenthesis('{[()]}'))
print(valid_parenthesis('({)}'))
print(valid_parenthesis('{([])}][]'))
