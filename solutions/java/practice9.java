// Problem: Clear Digits
// Source: https://leetcode.com/problems/clear-digits/
// Difficulty: Easy
// Topic: String, Stack

class Solution {
    public String clearDigits(String s) {
        StringBuilder result = new StringBuilder();

        for (int i = 0; i < s.length(); i++) {
            char ch = s.charAt(i);

            if (Character.isDigit(ch) && result.length() > 0) {
                result.deleteCharAt(result.length() - 1);
            } else {
                result.append(ch);
            }
        }

        return result.toString();
    }
}
