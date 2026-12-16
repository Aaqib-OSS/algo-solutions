# Problem: Palindrome Number
# Source: https://leetcode.com/problems/palindrome-number/
# Difficulty: Easy
# Topic: Math, String
# Note: Convert the number to text and compare it with its reverse; negative numbers are never palindromes.


def is_palindrome(value):
    """Return True when value reads the same forwards and backwards."""
    if isinstance(value, bool):
        return False

    try:
        number = int(value)
    except (TypeError, ValueError):
        return False

    text = str(number)
    return text == text[::-1]


if __name__ == "__main__":
    value = int(input())
    print("Palindrome" if is_palindrome(value) else "Not Palindrome")
