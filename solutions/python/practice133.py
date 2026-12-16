# Problem: Longest Substring Without Repeating Characters
# Source: https://leetcode.com/problems/longest-substring-without-repeating-characters/
# Difficulty: Medium
# Topic: String, Sliding Window
# Note: Shrink the window only until the duplicate leaves it.


def longest_substring(s):
    """Return the length of the longest substring without repeating characters."""
    seen = set()
    left = longest = 0
    for right, char in enumerate(s):
        while char in seen:
            seen.remove(s[left])
            left += 1
        seen.add(char)
        longest = max(longest, right - left + 1)
    return longest


print(longest_substring("abcabcbb")) # == 3
print(longest_substring("bbbbb"))    # == 1
print(longest_substring("pwwkew"))   # == 3
print(longest_substring("abcdac"))   # == 4
