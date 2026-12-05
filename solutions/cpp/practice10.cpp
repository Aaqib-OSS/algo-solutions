// Problem: First Letter to Appear Twice
// Source: https://leetcode.com/problems/first-letter-to-appear-twice/
// Difficulty: Easy
// Topic: strings, hash map
// Status: Done

#include <string>
#include <unordered_set>

char firstLetterTwice(const std::string& s) {
    std::unordered_set<char> seen;

    for (char letter : s) {
        if (seen.count(letter)) {
            return letter;
        }

        seen.insert(letter);
    }

    return '\0';
}

int main() {
    return 0;
}
