public class test_practice9 {
    public static void main(String[] args) {
        Solution solution = new Solution();

        check(solution.clearDigits("abc3d2"), "ab");
        check(solution.clearDigits("cb34"), "");
        check(solution.clearDigits("a1b2c3"), "");
        check(solution.clearDigits("abc"), "abc");
        check(solution.clearDigits("123"), "3");
        check(solution.clearDigits("leet99code"), "lecode");

        System.out.println("OK");
    }

    private static void check(String actual, String expected) {
        if (!actual.equals(expected)) {
            throw new AssertionError(
                "Expected " + expected + " but got " + actual
            );
        }
    }
}

