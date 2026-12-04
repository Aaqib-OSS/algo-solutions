import os
import sys
import unittest

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "..", "solutions", "python"))

from practice200 import Solution  # noqa: E402


class GetFinalStateTest(unittest.TestCase):
    def setUp(self):
        self.sol = Solution()

    def test_examples(self):
        self.assertEqual(self.sol.getFinalState([1, 2, 3], 3, 10), [10, 20, 30])
        self.assertEqual(self.sol.getFinalState([1, 1, 1], 3, 10), [10, 10, 10])
        self.assertEqual(self.sol.getFinalState([1, 2, 3], 0, 10), [1, 2, 3])
        self.assertEqual(self.sol.getFinalState([2, 1, 3, 5, 6], 5, 2), [8, 4, 6, 5, 6])

    def test_ties_use_first_occurrence(self):
        self.assertEqual(self.sol.getFinalState([3, 1, 1], 1, 4), [3, 4, 1])
        self.assertEqual(self.sol.getFinalState([5, 5], 1, 2), [10, 5])

    def test_multiplier_one_keeps_values(self):
        self.assertEqual(self.sol.getFinalState([4, 2, 7], 5, 1), [4, 2, 7])

    def test_single_element(self):
        self.assertEqual(self.sol.getFinalState([3], 4, 2), [48])

    def test_matches_simple_scan(self):
        def brute(nums, k, multiplier):
            nums = list(nums)
            for _ in range(k):
                i = nums.index(min(nums))
                nums[i] *= multiplier
            return nums

        cases = [
            ([1, 2, 3, 4, 5], 7, 2),
            ([9, 1, 9, 1, 9], 6, 3),
            ([100, 1, 50, 2], 10, 5),
            ([1, 1, 1, 1], 9, 1),
        ]
        for nums, k, multiplier in cases:
            self.assertEqual(
                self.sol.getFinalState(list(nums), k, multiplier),
                brute(nums, k, multiplier),
            )


if __name__ == "__main__":
    unittest.main()
