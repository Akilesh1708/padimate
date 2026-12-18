"""CodeArena problem bank: 24 problems across 12 topics (Easy/Medium/Hard).

Every problem is solvable in any supported language (C, C++, Java, Python,
JavaScript) from standard input to standard output. Samples are shown to
users; hidden tests stay on the server and are never sent to the frontend.
"""


def _p(slug, title, topic, difficulty, description, input_format, output_format,
       constraints, samples, hidden):
    return {
        'slug': slug,
        'title': title,
        'topic': topic,
        'difficulty': difficulty,
        'description': description,
        'input_format': input_format,
        'output_format': output_format,
        'constraints': constraints,
        'samples': [
            {'input': s[0], 'output': s[1], 'explanation': s[2] if len(s) > 2 else ''}
            for s in samples
        ],
        'hidden_tests': [
            {'input': h[0], 'output': h[1]} for h in hidden
        ],
    }


PROBLEMS = [
    _p('sum-of-array-elements', 'Sum of Array Elements', 'Arrays', 'Easy',
       'Given an array of integers, print the sum of all its elements.',
       'First line: integer n (number of elements).\nSecond line: n space-separated integers (may span multiple lines).',
       'Print a single integer: the sum of all elements.',
       '1 <= n <= 1000\n-10^6 <= elements <= 10^6',
       [('5\n1 2 3 4 5', '15', '1 + 2 + 3 + 4 + 5 = 15.')],
       [('4\n-1 2 -3 4', '2'), ('1\n42', '42'), ('6\n10 20 30 40 50 60', '210')]),

    _p('second-largest-element', 'Second Largest Element', 'Arrays', 'Easy',
       'Given an array of integers, find the second largest distinct value in it.',
       'First line: integer n.\nSecond line: n space-separated integers.',
       'Print the second largest distinct value. If there is no second distinct value, print -1.',
       '1 <= n <= 1000\n-10^9 <= elements <= 10^9',
       [('5\n1 4 2 5 3', '4', 'Largest is 5, second largest is 4.')],
       [('4\n9 1 9 2', '2'), ('6\n10 10 5 5 7 7', '7'), ('3\n7 7 7', '-1')]),

    _p('reverse-string', 'Reverse a String', 'Strings', 'Easy',
       'Given a string, print it in reverse order.',
       'A single line of text (may contain spaces). Leading and trailing whitespace is ignored.',
       'Print the reversed string.',
       '1 <= length <= 1000',
       [('hello', 'olleh', 'Characters in reverse order.')],
       [('racecar', 'racecar'), ('Coding Practice', 'ecitcarP gnidoC')]),

    _p('count-vowels-consonants', 'Count Vowels and Consonants', 'Strings', 'Easy',
       'Count the vowels (a, e, i, o, u - case-insensitive) and consonants (other letters) in a string.',
       'A single line of text.',
       'Print vowels=<count> consonants=<count> in exactly that format, separated by one space.',
       '1 <= length <= 1000',
       [('hello', 'vowels=2 consonants=3', 'e and o are vowels; h, l, l are consonants.')],
       [('AeIoU bcdf', 'vowels=5 consonants=4'), ('xyz', 'vowels=0 consonants=3')]),

    _p('sum-of-natural-numbers', 'Sum of Natural Numbers', 'Loops', 'Easy',
       'Given a number n, print the sum of the first n natural numbers (1 + 2 + ... + n).',
       'A single integer n.',
       'Print the sum as an integer.',
       '1 <= n <= 10^9',
       [('5', '15', '1 + 2 + 3 + 4 + 5 = 15.')],
       [('100', '5050'), ('1', '1')]),

    _p('multiplication-table', 'Multiplication Table', 'Loops', 'Easy',
       'Given a number n, print its multiplication table for multipliers 1 to 10.',
       'A single integer n.',
       'Print 10 lines, each in the format: n x i = product',
       '1 <= n <= 1000',
       [('3', '3 x 1 = 3\n3 x 2 = 6\n3 x 3 = 9\n3 x 4 = 12\n3 x 5 = 15\n3 x 6 = 18\n3 x 7 = 21\n3 x 8 = 24\n3 x 9 = 27\n3 x 10 = 30', 'Each line shows n times the multiplier 1..10.')],
       [('7', '7 x 1 = 7\n7 x 2 = 14\n7 x 3 = 21\n7 x 4 = 28\n7 x 5 = 35\n7 x 6 = 42\n7 x 7 = 49\n7 x 8 = 56\n7 x 9 = 63\n7 x 10 = 70')]),

    _p('factorial', 'Factorial', 'Functions', 'Easy',
       'Write a function to compute the factorial of a number n (product of all integers from 1 to n).',
       'A single integer n.',
       'Print the factorial of n.',
       '0 <= n <= 20',
       [('5', '120', '5! = 5 x 4 x 3 x 2 x 1 = 120.')],
       [('0', '1'), ('10', '3628800')]),

    _p('gcd-of-two-numbers', 'GCD of Two Numbers', 'Functions', 'Medium',
       'Write a function that returns the Greatest Common Divisor (GCD) of two numbers.',
       'Two space-separated integers a and b on one line.',
       'Print the GCD of a and b.',
       '1 <= a, b <= 10^9',
       [('12 18', '6', 'GCD(12, 18) = 6.')],
       [('7 13', '1'), ('100 80', '20')]),

    _p('fibonacci-term', 'Fibonacci Term', 'Recursion', 'Medium',
       'Using recursion, find the n-th Fibonacci number where F(0) = 0 and F(1) = 1.',
       'A single 0-based index n.',
       'Print the n-th Fibonacci number.',
       '0 <= n <= 45',
       [('6', '8', 'Sequence: 0, 1, 1, 2, 3, 5, 8 - so F(6) = 8.')],
       [('0', '0'), ('10', '55')]),

    _p('power-using-recursion', 'Power Using Recursion', 'Recursion', 'Medium',
       'Using recursion, compute base raised to the power exp.',
       'Two space-separated integers: base and exp.',
       'Print base^exp as an integer.',
       '-10 <= base <= 10\n0 <= exp <= 30',
       [('2 10', '1024', '2^10 = 1024.')],
       [('5 0', '1'), ('3 4', '81')]),

    _p('linear-search', 'Linear Search', 'Searching', 'Easy',
       'Search for a target value in an array by checking each element in order.',
       'First line: integer n.\nSecond line: n space-separated integers.\nThird line: the target value.',
       'Print the 0-based index of the first occurrence of the target, or -1 if not found.',
       '1 <= n <= 10000',
       [('5\n4 7 2 9 5\n9', '3', '9 is at index 3.')],
       [('4\n1 2 3 4\n99', '-1'), ('6\n5 5 5 1 2 3\n5', '0')]),

    _p('binary-search', 'Binary Search', 'Searching', 'Medium',
       'Search for a target in a sorted (ascending) array using binary search.',
       'First line: integer n.\nSecond line: n space-separated integers in ascending order.\nThird line: the target value.',
       'Print the 0-based index of the target, or -1 if not found.',
       '1 <= n <= 10000',
       [('6\n1 3 5 7 9 11\n7', '3', '7 is at index 3.')],
       [('5\n1 3 5 7 9\n20', '-1'), ('5\n1 3 5 7 9\n1', '0')]),

    _p('sort-array', 'Sort an Array', 'Sorting', 'Easy',
       'Sort the given array in ascending order.',
       'First line: integer n.\nSecond line: n space-separated integers.',
       'Print the sorted elements in ascending order, separated by spaces.',
       '1 <= n <= 10000\n-10^9 <= elements <= 10^9',
       [('5\n9 2 5 1 3', '1 2 3 5 9', 'Elements in ascending order.')],
       [('6\n-1 5 -10 0 3 3', '-10 -1 0 3 3 5'), ('1\n42', '42')]),

    _p('merge-two-sorted-arrays', 'Merge Two Sorted Arrays', 'Sorting', 'Medium',
       'Merge two arrays that are each sorted in ascending order into one sorted array.',
       'First line: n m (sizes of the two arrays).\nSecond line: n integers (first array).\nThird line: m integers (second array).',
       'Print the merged sorted array, elements separated by spaces.',
       '0 <= n, m <= 10000',
       [('3 3\n1 4 7\n2 3 8', '1 2 3 4 7 8', 'Interleaving both sorted arrays.')],
       [('2 2\n10 20\n5 15', '5 10 15 20'), ('4 1\n1 2 3 4\n0', '0 1 2 3 4')]),

    _p('pair-sum-in-sorted-array', 'Pair Sum in Sorted Array', 'Two Pointers', 'Medium',
       'In a sorted array, find two indices i < j whose values add up to the target. Use the two-pointer technique. If several pairs exist, report the one with the smallest i, then smallest j.',
       'First line: n target.\nSecond line: n space-separated integers in ascending order.',
       'Print i j (0-based) separated by a space, or -1 -1 if no pair exists.',
       '2 <= n <= 10000',
       [('6 16\n2 5 8 11 15 20', '1 3', '5 + 11 = 16 at indices 1 and 3.')],
       [('5 14\n1 2 3 4 10', '3 4'), ('4 99\n1 2 3 4', '-1 -1')]),

    _p('remove-duplicates-sorted-array', 'Count Unique in Sorted Array', 'Two Pointers', 'Easy',
       'Given a sorted array with possible duplicates, count how many distinct values it contains using two pointers.',
       'First line: integer n.\nSecond line: n space-separated integers in ascending order.',
       'Print the count of distinct values.',
       '1 <= n <= 10000',
       [('7\n1 1 2 2 3 3 3', '3', 'Distinct values are 1, 2 and 3.')],
       [('4\n5 5 5 5', '1'), ('5\n1 2 3 4 5', '5')]),

    _p('max-sum-subarray-size-k', 'Maximum Sum Subarray of Size K', 'Sliding Window', 'Medium',
       'Among all contiguous subarrays of size k, find the maximum sum using the sliding window technique.',
       'First line: n k.\nSecond line: n space-separated integers.',
       'Print the maximum subarray sum of size k.',
       '1 <= k <= n <= 10000',
       [('7 3\n2 1 5 1 3 2 8', '13', 'Window sums are 8, 7, 9, 6 and 13 - the maximum is 13.')],
       [('5 2\n4 -1 2 1 -5', '3'), ('4 4\n1 2 3 4', '10')]),

    _p('smallest-subarray-sum-at-least-k', 'Smallest Subarray With Sum At Least K', 'Sliding Window', 'Hard',
       'Given an array of positive integers, find the length of the smallest contiguous subarray whose sum is at least k. Use a sliding window.',
       'First line: n k.\nSecond line: n positive space-separated integers.',
       'Print the smallest length, or -1 if no subarray reaches k.',
       '1 <= n <= 100000\nAll elements are positive',
       [('6 7\n2 3 1 2 4 3', '2', '[4, 3] at the end sums to 7 with length 2 - the shortest such subarray.')],
       [('5 100\n2 3 1 2 4', '-1'), ('3 5\n5 1 1', '1')]),

    _p('count-distinct-elements', 'Count Distinct Elements', 'Hashing', 'Medium',
       'Count how many distinct values appear in the array using a hash set.',
       'First line: integer n.\nSecond line: n space-separated integers.',
       'Print the number of distinct elements.',
       '1 <= n <= 100000',
       [('7\n1 2 2 3 3 3 4', '4', 'Distinct values: 1, 2, 3, 4.')],
       [('5\n9 9 9 9 9', '1'), ('6\n-1 0 -1 5 5 0', '3')]),

    _p('first-non-repeating-character', 'First Non-Repeating Character', 'Hashing', 'Medium',
       'Find the first character in the string that appears exactly once, scanning left to right.',
       'A single non-empty line of text (read the whole line, trimmed).',
       'Print that character, or -1 if every character repeats.',
       '1 <= length <= 100000',
       [('aabbc', 'c', 'a and b repeat; c appears once.')],
       [('stress', 't'), ('aabb', '-1')]),

    _p('climbing-stairs', 'Climbing Stairs', 'Dynamic Programming', 'Medium',
       'You can climb 1 or 2 steps at a time. Count the number of distinct ways to reach the top of n stairs.',
       'A single integer n.',
       'Print the number of distinct ways.',
       '1 <= n <= 45',
       [('5', '8', 'Ways for 5 stairs: 8.')],
       [('1', '1'), ('10', '89')]),

    _p('longest-increasing-subsequence', 'Longest Increasing Subsequence', 'Dynamic Programming', 'Hard',
       'Find the length of the longest strictly increasing subsequence (not necessarily contiguous).',
       'First line: integer n.\nSecond line: n space-separated integers.',
       'Print the length of the longest increasing subsequence.',
       '1 <= n <= 2500',
       [('8\n10 9 2 5 3 7 101 18', '4', 'Example subsequence: 2, 3, 7, 101 (length 4).')],
       [('5\n5 4 3 2 1', '1'), ('6\n1 2 3 4 5 6', '6')]),

    _p('valid-parentheses', 'Valid Parentheses', 'Data Structures and Algorithms', 'Hard',
       'Given a string containing only (), [] and {}, determine whether it is valid: every opening bracket is closed by the same type in the correct order.',
       'A single line of bracket characters (may be empty-ish whitespace trimmed).',
       'Print true if valid, otherwise false (lowercase).',
       '0 <= length <= 10000\nCharacters are only from ()[]{}',
       [('()[]{}', 'true', 'All pairs match and nest correctly.')],
       [('([)]', 'false'), ('(', 'false'), ('{[()]}', 'true')]),

    _p('evaluate-postfix-expression', 'Evaluate Postfix Expression', 'Data Structures and Algorithms', 'Hard',
       'Evaluate a postfix (Reverse Polish) expression using a stack. Tokens are space-separated integers and the operators + - * /. Division truncates toward zero.',
       'One line: space-separated tokens of the postfix expression.',
       'Print the integer result of the expression.',
       '1 <= tokens <= 1000\nDivision by zero never occurs',
       [('2 3 4 * +', '14', '3*4=12, then 2+12=14.')],
       [('8 2 /', '4'), ('5 1 2 + 4 * + 3 -', '14'), ('0 7 - 2 /', '-3')]),
]

# ---- Category collections (each category has its own separate bank) ----
_DSA_HINTS = {
    'sum-of-array-elements': 'Accumulate a running total while iterating the array.',
    'second-largest-element': 'Track the largest and second-largest distinct values in one pass.',
    'reverse-string': 'Two pointers swapping ends, or build the reversed string char by char.',
    'count-vowels-consonants': 'Lowercase the string; count chars in "aeiou" vs the other letters.',
    'sum-of-natural-numbers': 'Loop 1..n adding each value (or use n*(n+1)/2).',
    'multiplication-table': 'Loop i from 1 to 10 printing n*i.',
    'factorial': 'factorial(0)=1; otherwise n * factorial(n-1).',
    'gcd-of-two-numbers': 'Euclidean algorithm: while b != 0: a, b = b, a % b.',
    'fibonacci-term': 'fib(n) = fib(n-1) + fib(n-2) with fib(0)=0, fib(1)=1.',
    'power-using-recursion': 'power(x,0)=1; else x * power(x, n-1).',
    'linear-search': 'Scan from the start and return the first index that matches.',
    'binary-search': 'Halve the range each step comparing with the middle element.',
    'sort-array': 'Implement or apply an O(n log n) sort on the array.',
    'merge-two-sorted-arrays': 'Two pointers taking the smaller front element each step.',
    'pair-sum-in-sorted-array': 'Two pointers from both ends: move right if sum too big, left if too small.',
    'remove-duplicates-sorted-array': 'Slow/fast pointers: copy only values different from the previous.',
    'max-sum-subarray-size-k': 'Sliding window: first window sum, then add entering / remove leaving.',
    'smallest-subarray-sum-at-least-k': 'Grow the window until the sum reaches k, then shrink from the left.',
    'count-distinct-elements': 'A set (or map) gives the distinct count directly.',
    'first-non-repeating-character': 'Count frequencies first, then scan again for the first count==1.',
    'climbing-stairs': 'ways(n) = ways(n-1) + ways(n-2) — DP or iteration.',
    'longest-increasing-subsequence': 'dp[i] = 1 + max(dp[j]) for j<i with arr[j]<arr[i].',
    'valid-parentheses': 'Push openers on a stack; a closer must match the stack top.',
    'evaluate-postfix-expression': 'Numbers push; an operator pops two values, applies, pushes back.',
}

for _entry in PROBLEMS:
    _entry.setdefault('category', 'Data Structures & Algorithms')
    _entry.setdefault('kind', 'code')
    _entry.setdefault('hints', _DSA_HINTS.get(_entry['slug'], 'Think about the simplest approach first, then check edge cases (empty, single element, negatives).'))
    _entry.setdefault('checks', [])

from routes.codearena_data_python import PROBLEMS as _PYTHON_PROBLEMS
from routes.codearena_data_java import PROBLEMS as _JAVA_PROBLEMS
from routes.codearena_data_javascript import PROBLEMS as _JS_PROBLEMS
from routes.codearena_data_web import PROBLEMS as _WEB_PROBLEMS
from routes.codearena_data_dsa_extra import PROBLEMS as _DSA_EXTRA_PROBLEMS

PROBLEMS = PROBLEMS + _PYTHON_PROBLEMS + _JAVA_PROBLEMS + _JS_PROBLEMS + _WEB_PROBLEMS + _DSA_EXTRA_PROBLEMS

CATEGORIES = [
    'Python',
    'Java',
    'JavaScript',
    'HTML & CSS',
    'Data Structures & Algorithms',
]
