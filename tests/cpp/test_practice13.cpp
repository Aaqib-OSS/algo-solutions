#include <cassert>

#define main solution_main
#include "../../solutions/cpp/practice13.cpp"
#undef main

int main() {
    // Test normal cases
    assert(countCapitalLetters("Florida Getaway") == 3);
    assert(countCapitalLetters("AROUND town") == 7);

    // Test edge cases
    assert(countCapitalLetters("") == 1);

    std::cout << "All tests passed!" << std::endl;
    return 0;
}