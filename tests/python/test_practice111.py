import io
import os
import runpy
import unittest
from unittest.mock import patch

SOLUTION_PATH = os.path.join(os.path.dirname(__file__), "..", "..", "solutions", "python", "practice111.py")


class ProductExceptSelfTest(unittest.TestCase):
    def check_product(self, values, expected):
        inputs = [str(len(values)), " ".join(map(str, values))]
        with patch("builtins.input", side_effect=inputs), patch("sys.stdout", new_callable=io.StringIO) as buf:
            runpy.run_path(SOLUTION_PATH, run_name="__main__")
        self.assertEqual(buf.getvalue().splitlines()[-1], expected)

    def test_example(self):
        self.check_product([1, 2, 3, 4], "24 12 8 6")

    def test_one_zero_with_negative_values(self):
        self.check_product([-1, 2, 0, 4], "0 0 -8 0")

    def test_two_zeros(self):
        self.check_product([0, 2, 0], "0 0 0")

    def test_pair(self):
        self.check_product([-3, 7], "7 -3")


if __name__ == "__main__":
    unittest.main()

