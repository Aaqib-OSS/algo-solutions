#include <cassert>
#include <vector>

#define main solution_main
#include "../../solutions/cpp/practice11.cpp"
#undef main

int main()
{
    assert((runningSum({1, 2, 3, 4}) == std::vector<int>{1, 3, 6, 10}));
    assert((runningSum({1, 1, 1, 1, 1}) == std::vector<int>{1, 2, 3, 4, 5}));
    assert((runningSum({3, 1, 2, 10}) == std::vector<int>{3, 4, 6, 16}));
    assert((runningSum({}) == std::vector<int>{}));
    assert((runningSum({5}) == std::vector<int>{5}));

    return 0;
}