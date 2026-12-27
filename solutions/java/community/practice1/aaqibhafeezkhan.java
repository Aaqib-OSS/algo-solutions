// Note: Uses a primitive character array as a stack to track unmatched opening brackets.
class Solution {
    public boolean isValid(String s) {
        char[] stack = new char[s.length()];
        int size = 0;

        for (int i = 0; i < s.length(); i++) {
            char current = s.charAt(i);
            switch (current) {
                case '(':
                case '[':
                case '{':
                    stack[size++] = current;
                    break;
                case ')':
                    if (size == 0 || stack[--size] != '(') return false;
                    break;
                case ']':
                    if (size == 0 || stack[--size] != '[') return false;
                    break;
                case '}':
                    if (size == 0 || stack[--size] != '{') return false;
                    break;
                default:
                    return false;
            }
        }

        return size == 0;
    }
}
