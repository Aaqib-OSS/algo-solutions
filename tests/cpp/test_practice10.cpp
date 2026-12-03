#include <cassert>

#define main solution_main
#include "../../solutions/cpp/practice10.cpp"
#undef main

int main() {
    assert(firstLetterTwice("abccbaacz") == 'c');
    assert(firstLetterTwice("abcdd") == 'd');
    assert(firstLetterTwice("abc") == '\0');
    assert(firstLetterTwice("a") == '\0');
    assert(firstLetterTwice("") == '\0');

    return 0;
}
