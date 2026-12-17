# Problem: Product of Array Except Self
# Source: https://leetcode.com/problems/product-of-array-except-self/
# Difficulty: Medium
# Note: Combine the products to the left and right of each index without division.
# Time: O(n), Space: O(1) beyond the input and result.

n = int(input('Enter the number of elements: '))
print(f"Enter {n} elements:")
arr = list(map(int, input().split()))
res = [1] * n

prefix = 1
for i in range(n):
    res[i] = prefix
    prefix *= arr[i]

suffix = 1
for i in range(n - 1, -1, -1):
    res[i] *= suffix
    suffix *= arr[i]

print("Product array is:")
print(" ".join(map(str, res)))
