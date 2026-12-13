#include <cassert>
#include <vector>

#define main solution_main
#include "../../solutions/cpp/practice12.cpp"
#undef main

int main()
{
    assert(maxSubArray({-2, 1, -3, 4, -1, 2, 1, -5, 4}) == 6);
    assert(maxSubArray({1}) == 1);
    assert(maxSubArray({5, 4, -1, 7, 8}) == 23);
    assert(maxSubArray({-1, -2, -3}) == -1);
    assert(maxSubArray({0, 0, 0}) == 0);
    assert(maxSubArray({-2, -1}) == -1);
    assert(maxSubArray({2, -1, 2, 3, -9, 4}) == 6);
    assert(maxSubArray({-5, 4, -1, 7, -8, 3}) == 10);
    assert(maxSubArray({-1, 0, -2}) == 0);
    assert(maxSubArray({10000, -10000, 10000}) == 10000);
    return 0;
}