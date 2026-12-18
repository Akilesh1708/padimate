"""Python category problem bank: 15 Easy + 20 Medium + 10 Hard = 45."""
import math
from routes.codearena_builder import code_problem as P

CAT = 'Python'


def ints(s):
    return list(map(int, s.split()))


def is_prime(n):
    if n < 2:
        return False
    for i in range(2, int(n ** 0.5) + 1):
        if n % i == 0:
            return False
    return True


def fib_term(n):
    a, b = 0, 1
    for _ in range(n):
        a, b = b, a + b
    return a


def _word_freq(s):
    counts = {}
    for w in s.split():
        counts[w] = counts.get(w, 0) + 1
    return list(counts.items())


def _bin_search(vals):
    n, arr, target = vals[0], vals[1:1 + vals[0]], vals[1 + vals[0]]
    lo, hi = 0, n - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if arr[mid] == target:
            return mid
        if arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1


def _valid_pw(pw):
    return (len(pw) >= 8 and any(c.isupper() for c in pw)
            and any(c.isdigit() for c in pw)
            and any(c in '@$%!' for c in pw))


def _lookup(s):
    lines = [l for l in s.strip().splitlines() if l.strip()]
    n = int(lines[0])
    records = {}
    for line in lines[1:1 + n]:
        parts = line.split()
        records[parts[0]] = parts[1]
    query = lines[1 + n].split()[0]
    return records.get(query, 'Not Found')


def _library_ops(s):
    lines = [l.strip() for l in s.strip().splitlines() if l.strip()]
    count = int(lines[0])
    added = set()
    for line in lines[1:]:
        if line == 'END':
            break
        parts = line.split(None, 1)
        if len(parts) < 2:
            continue
        op, title = parts[0], parts[1]
        if op == 'ADD':
            if title not in added:
                added.add(title); count += 1
        elif op == 'BORROW':
            if title in added:
                added.discard(title); count -= 1
            elif count > 0:
                count -= 1
        elif op == 'RETURN':
            if title not in added:
                added.add(title); count += 1
    return count


def _hanoi(n):
    moves = []

    def rec(k, src, dst, aux):
        if k == 0:
            return
        rec(k - 1, src, aux, dst)
        moves.append(f"Move disk {k} from {src} to {dst}")
        rec(k - 1, aux, dst, src)

    rec(n, 'A', 'C', 'B')
    return moves


def _matrix(s):
    lines = [l for l in s.strip().splitlines() if l.strip()]
    r, c = map(int, lines[0].split())
    return r, c, [list(map(int, lines[i + 1].split())) for i in range(r)]


def _transpose(s):
    r, c, m = _matrix(s)
    return '\n'.join(' '.join(str(m[i][j]) for i in range(r)) for j in range(c))


def _spiral(s):
    r, c, m = _matrix(s)
    out = []
    top, bottom, left, right = 0, r - 1, 0, c - 1
    while top <= bottom and left <= right:
        for j in range(left, right + 1):
            out.append(m[top][j])
        top += 1
        for i in range(top, bottom + 1):
            out.append(m[i][right])
        right -= 1
        if top <= bottom:
            for j in range(right, left - 1, -1):
                out.append(m[bottom][j])
            bottom -= 1
        if left <= right:
            for i in range(bottom, top - 1, -1):
                out.append(m[i][left])
            left += 1
    return out


ROWS = [
    # ---------------- Easy (15) ----------------
    P(CAT, 'py-sum-of-two-numbers', 'Sum of Two Numbers', 'Variables and Data Types', 'Easy',
      'Read two integers and print their sum.', 'Two integers separated by space.', 'Print the sum as a single integer.',
      '1 <= values <= 10^6', ['7 8', '100 250', '-5 5'], lambda s: str(sum(ints(s))),
      'Read both numbers with input().split() and add them.', '7 + 8 = 15.'),
    P(CAT, 'py-rectangle-area-perimeter', 'Rectangle Area and Perimeter', 'Variables and Data Types', 'Easy',
      'Read length and breadth of a rectangle. Print its area and perimeter on separate lines.',
      'Two integers: length and breadth.', 'First line: area. Second line: perimeter.',
      '1 <= values <= 10^4', ['5 4', '10 3', '7 7'],
      lambda s: f"{ints(s)[0] * ints(s)[1]}\n{2 * (ints(s)[0] + ints(s)[1])}",
      'Area = length * breadth. Perimeter = 2 * (length + breadth).', 'Area = 5*4 = 20, perimeter = 2*(5+4) = 18.'),
    P(CAT, 'py-celsius-to-fahrenheit', 'Celsius to Fahrenheit', 'Variables and Data Types', 'Easy',
      'Convert a temperature from Celsius to Fahrenheit. Formula: F = C * 9/5 + 32.',
      'One integer: temperature in Celsius.', 'Print Fahrenheit with one decimal place.',
      '-50 <= C <= 60', ['0', '100', '-10'], lambda s: f"{ints(s)[0] * 9 / 5 + 32:.1f}",
      'Substitute C in F = C * 9/5 + 32 and format with one decimal using f-string.', '0*9/5 + 32 = 32.0'),
    P(CAT, 'py-even-or-odd', 'Even or Odd', 'Conditional Statements', 'Easy',
      'Read an integer and print "Even" if it is divisible by 2, otherwise print "Odd".',
      'One integer.', 'Print Even or Odd.', '-10^9 <= n <= 10^9',
      ['4', '7', '0'], lambda s: 'Even' if ints(s)[0] % 2 == 0 else 'Odd',
      'Use the remainder operator: n % 2 == 0 means even.', '4 % 2 == 0, so Even.'),
    P(CAT, 'py-largest-of-two', 'Largest of Two Numbers', 'Conditional Statements', 'Easy',
      'Read two integers and print the larger one. If both are equal, print either value.',
      'Two integers separated by space.', 'Print the larger integer.',
      '1 <= values <= 10^6', ['3 9', '12 5', '7 7'], lambda s: str(max(ints(s))),
      'Compare with if/else, or use max().', 'max(3, 9) = 9.'),
    P(CAT, 'py-multiplication-table', 'Multiplication Table', 'Loops', 'Easy',
      'Read an integer n and print its multiplication table from n*1 to n*10, one per line.',
      'One integer n.', 'Print 10 lines: n, 2n, 3n, ..., 10n.',
      '1 <= n <= 1000', ['3', '7', '12'], lambda s: '\n'.join(str(ints(s)[0] * i) for i in range(1, 11)),
      'Loop i from 1 to 10 and print n * i.', '3*1=3, 3*2=6, ..., 3*10=30.'),
    P(CAT, 'py-sum-first-n', 'Sum of First N Natural Numbers', 'Loops', 'Easy',
      'Read n and print 1 + 2 + ... + n.', 'One integer n.', 'Print the sum.',
      '1 <= n <= 10^5', ['5', '10', '100'], lambda s: str(ints(s)[0] * (ints(s)[0] + 1) // 2),
      'Use a loop, or the formula n*(n+1)/2.', '1+2+3+4+5 = 15.'),
    P(CAT, 'py-reverse-number', 'Reverse a Number', 'Number Programs', 'Easy',
      'Read an integer and print it with its digits reversed. Leading zeros in the result are dropped.',
      'One non-negative integer.', 'Print the reversed number.',
      '0 <= n <= 10^9', ['123', '1200', '7'], lambda s: str(int(s.strip()[::-1] or '0')),
      'Convert to string, reverse it, convert back to int.', '"123" reversed is "321".'),
    P(CAT, 'py-count-digits', 'Count Digits in a Number', 'Number Programs', 'Easy',
      'Read an integer and print how many digits it has. Note: 0 has 1 digit.',
      'One non-negative integer.', 'Print the number of digits.',
      '0 <= n <= 10^18', ['12345', '0', '99'], lambda s: str(len(s.strip().lstrip('-')) or 1),
      ' len(str(n)) works, but remember 0 has one digit.', '12345 has 5 digits.'),
    P(CAT, 'py-uppercase-string', 'Convert String to Uppercase', 'Strings', 'Easy',
      'Read a single word (no spaces) and print it in uppercase letters.',
      'One word.', 'Print the word in uppercase.',
      '1 <= length <= 100', ['hello', 'Python', 'codeArena'], lambda s: s.strip().upper(),
      'Use the built-in upper() method on the string.', '"hello".upper() = "HELLO".'),
    P(CAT, 'py-list-sum', 'Sum of List Elements', 'Lists and Tuples', 'Easy',
      'Read n, then n integers. Print their sum.', 'First line: n. Second line: n integers.',
      'Print the sum.', '1 <= n <= 10^5',
      ['5\n1 2 3 4 5', '3\n10 20 30', '1\n42'], lambda s: str(sum(ints(s)[1:])),
      'Store values in a list and use sum().', '1+2+3+4+5 = 15.'),
    P(CAT, 'py-list-maximum', 'Maximum in a List', 'Lists and Tuples', 'Easy',
      'Read n, then n integers. Print the largest value.', 'First line: n. Second line: n integers.',
      'Print the maximum value.', '1 <= n <= 10^5',
      ['5\n3 9 1 7 2', '4\n-5 -1 -9 -3', '1\n8'], lambda s: str(max(ints(s)[1:])),
      'Use max() on the list.', 'Largest of 3,9,1,7,2 is 9.'),
    P(CAT, 'py-square-using-function', 'Square of a Number Using a Function', 'Functions', 'Easy',
      'Write a function square(n) that returns n*n, call it with the input number and print the result.',
      'One integer n.', 'Print n squared.', '-1000 <= n <= 1000',
      ['6', '9', '0'], lambda s: str(ints(s)[0] ** 2),
      'Define def square(n): return n*n, then print square(n).', '6*6 = 36.'),
    P(CAT, 'py-right-triangle-pattern', 'Right Triangle Star Pattern', 'Pattern Programs', 'Easy',
      'Read n and print a right triangle of stars: row i has i stars, for i = 1..n.',
      'One integer n.', 'Print n lines of stars.', '1 <= n <= 50',
      ['4', '3', '5'], lambda s: '\n'.join('*' * i for i in range(1, ints(s)[0] + 1)),
      'Nested loop: outer for rows, inner prints stars, or use "*" * i.', 'n=4 gives rows of 1, 2, 3, 4 stars.'),
    P(CAT, 'py-factorial-recursive', 'Factorial Using Recursion', 'Recursion', 'Easy',
      'Read n and print n! computed with a recursive function.',
      'One integer n.', 'Print n factorial.', '0 <= n <= 20',
      ['5', '0', '7'], lambda s: str(math.factorial(ints(s)[0])),
      'Base case: factorial(0) = 1. Otherwise n * factorial(n-1).', '5! = 5*4*3*2*1 = 120.'),

    # ---------------- Medium (20) ----------------
    P(CAT, 'py-grade-calculator', 'Grade Calculator', 'Conditional Statements', 'Medium',
      'Read marks (0-100) and print the grade: A for 90+, B for 75+, C for 60+, D for 40+, else F.',
      'One integer: marks.', 'Print the grade letter.', '0 <= marks <= 100',
      ['85', '92', '35'], lambda s: 'A' if ints(s)[0] >= 90 else 'B' if ints(s)[0] >= 75 else 'C' if ints(s)[0] >= 60 else 'D' if ints(s)[0] >= 40 else 'F',
      'Check conditions from highest to lowest with if/elif/else.', '85 is >= 75 but < 90, so B.'),
    P(CAT, 'py-leap-year', 'Leap Year Check', 'Conditional Statements', 'Medium',
      'Read a year and print "Leap Year" or "Not Leap Year". A leap year is divisible by 400, or divisible by 4 but not by 100.',
      'One integer: year.', 'Print Leap Year / Not Leap Year.', '1 <= year <= 9999',
      ['2024', '1900', '2000'], lambda s: 'Leap Year' if (ints(s)[0] % 400 == 0 or (ints(s)[0] % 4 == 0 and ints(s)[0] % 100 != 0)) else 'Not Leap Year',
      'Apply the divisible-by-400 / 4-but-not-100 rule.', '2024 % 4 == 0 and % 100 != 0, so Leap Year.'),
    P(CAT, 'py-prime-check', 'Prime Number Check', 'Number Programs', 'Medium',
      'Read an integer and print "Prime" if it has exactly two divisors (1 and itself), otherwise "Not Prime".',
      'One integer n.', 'Print Prime or Not Prime.', '0 <= n <= 10^6',
      ['7', '10', '2'], lambda s: 'Prime' if is_prime(ints(s)[0]) else 'Not Prime',
      'Check divisibility up to sqrt(n) instead of up to n.', '7 is only divisible by 1 and 7.'),
    P(CAT, 'py-fibonacci-series', 'Fibonacci Series', 'Loops', 'Medium',
      'Read n and print the first n Fibonacci numbers starting with 0, 1, separated by spaces.',
      'One integer n (number of terms).', 'Print the series in one line, space-separated.',
      '1 <= n <= 50', ['7', '1', '10'],
      lambda s: ' '.join(str(fib_term(i)) for i in range(ints(s)[0])),
      'Keep two previous values and repeatedly add them.', '0, 1, 1, 2, 3, 5, 8 for n=7.'),
    P(CAT, 'py-gcd-two-numbers', 'GCD of Two Numbers', 'Number Programs', 'Medium',
      'Read two integers and print their Greatest Common Divisor.',
      'Two integers separated by space.', 'Print the GCD.', '1 <= values <= 10^9',
      lambda2 := ['48 18', '100 10', '17 5'], lambda s: str(math.gcd(*ints(s))),
      'Use math.gcd or the Euclidean algorithm with % in a loop.', 'gcd(48, 18) = 6.'),
    P(CAT, 'py-lcm-two-numbers', 'LCM of Two Numbers', 'Number Programs', 'Medium',
      'Read two integers and print their Least Common Multiple.',
      'Two integers separated by space.', 'Print the LCM.', '1 <= values <= 10^5',
      ['4 6', '7 5', '12 18'], lambda s: str(math.lcm(*ints(s))),
      'LCM = (a * b) // GCD(a, b).', 'lcm(4, 6) = 12.'),
    P(CAT, 'py-vowels-consonants', 'Count Vowels and Consonants', 'Strings', 'Medium',
      'Read a word. Print the number of vowels and consonants (letters only) separated by a space.',
      'One word (letters only).', 'Print: vowel_count consonant_count.',
      '1 <= length <= 1000',
      ['hello', 'AEIOU', 'xyzbc'],
      lambda s: f"{sum(1 for c in s.strip().lower() if c in 'aeiou')} {sum(1 for c in s.strip().lower() if c.isalpha() and c not in 'aeiou')}",
      'Lowercase the word, then count letters in "aeiou" and the rest.', 'hello: e,o vowels (2), h,l,l consonants (3).'),
    P(CAT, 'py-palindrome-string', 'Check Palindrome String', 'Strings', 'Medium',
      'Read a word and print "Palindrome" if it reads the same backwards, else "Not Palindrome". Comparison is case-insensitive.',
      'One word.', 'Print Palindrome / Not Palindrome.', '1 <= length <= 1000',
      ['Madam', 'hello', 'racecar'], lambda s: 'Palindrome' if s.strip().lower() == s.strip().lower()[::-1] else 'Not Palindrome',
      'Compare the lowercased word with its reverse.', '"Madam" reversed is "madam".'),
    P(CAT, 'py-count-words', 'Count Words in a Sentence', 'Strings', 'Medium',
      'Read a full sentence (one line) and print how many words it contains.',
      'One line of text.', 'Print the word count.', '1 <= length <= 1000',
      ['I love Python programming', 'Hello', '  spaced   out  words '],
      lambda s: str(len(s.strip().split())) if s.strip() else '0',
      'split() without arguments splits on any whitespace and ignores repeats.', 'The sentence has 4 words.'),
    P(CAT, 'py-remove-duplicates-list', 'Remove Duplicates from List', 'Lists and Tuples', 'Medium',
      'Read n, then n integers. Print the list with duplicates removed, keeping the first occurrence order.',
      'First line: n. Second line: n integers.', 'Print the deduplicated list, space-separated.',
      '1 <= n <= 10^5', ['6\n1 2 1 3 2 4', '4\n5 5 5 5', '3\n7 8 9'],
      lambda s: ' '.join(str(x) for x in dict.fromkeys(ints(s)[1:])),
      'dict.fromkeys preserves order while removing duplicates.', '1 2 1 3 2 4 becomes 1 2 3 4.'),
    P(CAT, 'py-second-largest-list', 'Second Largest in List', 'Lists and Tuples', 'Medium',
      'Read n (at least 2), then n integers. Print the second largest distinct value.',
      'First line: n. Second line: n integers.', 'Print the second largest distinct value.',
      '2 <= n <= 10^5', ['5\n10 30 20 40 5', '4\n9 9 3 1', '3\n-1 -5 -3'],
      lambda s: str(sorted(set(ints(s)[1:]), reverse=True)[1]),
      'Sort unique values descending and pick index 1.', 'Values 40,30,20,10,5 -> second largest 30.'),
    P(CAT, 'py-word-frequency-dict', 'Word Frequency Dictionary', 'Dictionaries and Sets', 'Medium',
      'Read a sentence. For every distinct word, print "word:count" on its own line, in order of first appearance.',
      'One line of text.', 'One "word:count" line per distinct word.', '1 <= length <= 1000',
      ['the cat and the dog', 'a a a b', 'hello world hello'],
      lambda s: '\n'.join(f"{w}:{c}" for w, c in _word_freq(s)),
      'Count with a dict.get(word, 0) pattern; dict keeps insertion order.', '"the" appears twice, "cat" once.'),
    P(CAT, 'py-common-set-elements', 'Common Elements of Two Sets', 'Dictionaries and Sets', 'Medium',
      'Read n, a list of n integers, m, and a list of m integers. Print common elements in ascending order, space-separated.',
      'Line 1: n. Line 2: n integers. Line 3: m. Line 4: m integers.', 'Print common elements ascending, or an empty line if none.',
      '1 <= n, m <= 10^4', ['5\n1 2 3 4 5\n3\n3 4 9', '3\n10 20 30\n3\n1 2 3'],
      lambda s: ' '.join(str(x) for x in sorted(set(ints(s)[1:1 + ints(s)[0]]) & set(ints(s)[2 + ints(s)[0]:]))),
      'Convert both lists to sets and use the & intersection operator.', 'Common of {1..5} and {3,4,9} is 3 4.'),
    P(CAT, 'py-binary-search', 'Binary Search', 'Searching and Sorting', 'Medium',
      'Read n, a sorted list of n integers, and a target. Print the index of the target (0-based) or -1 if absent.',
      'Line 1: n. Line 2: sorted list. Line 3: target.', 'Print the index or -1.',
      '1 <= n <= 10^5', ['5\n1 3 5 7 9\n7', '4\n2 4 6 8\n5'],
      lambda s: str(_bin_search(ints(s))),
      'Repeatedly halve the range: compare mid value with target.', '7 is at index 3.'),
    P(CAT, 'py-bubble-sort', 'Bubble Sort', 'Searching and Sorting', 'Medium',
      'Read n, then n integers. Print them in ascending order (implement bubble sort logic).',
      'First line: n. Second line: n integers.', 'Print sorted list, space-separated.',
      '1 <= n <= 10^4', ['5\n5 2 9 1 7', '4\n4 4 1 3'],
      lambda s: ' '.join(map(str, sorted(ints(s)[1:]))),
      'Repeatedly swap adjacent out-of-order pairs until sorted.', '5 2 9 1 7 becomes 1 2 5 7 9.'),
    P(CAT, 'py-file-word-count', 'Count Words in File Content', 'File Handling', 'Medium',
      'Treat the entire input as the contents of a text file. Print the number of lines, then the number of words, on separate lines.',
      'The whole input is the file content (may contain newlines).', 'First line: line count. Second line: word count.',
      'Lines <= 1000', ['Hello world\nSecond line here', 'One line only', 'a b c\nd e'],
      lambda s: f"{len(s.splitlines())}\n{len(s.split())}",
      'In real code you would open(path) and read(); here stdin plays the file. splitlines() counts lines.', '2 lines, 5 words.'),
    P(CAT, 'py-student-class-average', 'Student Class with Average Method', 'OOP Concepts', 'Medium',
      'Create a Student class storing n marks. Read the marks, compute the average with a method, and print it with 2 decimal places.',
      'First line: n. Second line: n marks.', 'Print the average with 2 decimal places.',
      '1 <= n <= 100', ['4\n80 90 70 60', '3\n100 100 100'],
      lambda s: f"{sum(ints(s)[1:]) / ints(s)[0]:.2f}",
      'Put marks in self.marks in __init__ and compute sum/len in a method.', '(80+90+70+60)/4 = 75.00.'),
    P(CAT, 'py-bank-account-oop', 'Bank Account Class', 'OOP Concepts', 'Medium',
      'Create a BankAccount class with an initial balance. Read initial balance and a withdrawal amount; print the balance after withdrawal.',
      'Two integers: initial balance, amount to withdraw.', 'Print the remaining balance.',
      '0 <= values <= 10^9', ['1000 250', '500 500', '200 50'],
      lambda s: str(ints(s)[0] - ints(s)[1]),
      'Store balance in __init__; withdraw() does self.balance -= amount.', '1000 - 250 = 750.'),
    P(CAT, 'py-pyramid-pattern', 'Number Pyramid Pattern', 'Pattern Programs', 'Medium',
      'Read n and print a pyramid: row i (1..n) contains numbers 1..i separated by spaces.',
      'One integer n.', 'Print n lines.', '1 <= n <= 20',
      ['4', '3', '5'], lambda s: '\n'.join(' '.join(str(j) for j in range(1, i + 1)) for i in range(1, ints(s)[0] + 1)),
      'Outer loop for rows, inner loop prints 1..i.', 'Row 4 is "1 2 3 4".'),
    P(CAT, 'py-fibonacci-recursive', 'Nth Fibonacci Using Recursion', 'Recursion', 'Medium',
      'Read n and print the nth Fibonacci number (F(0)=0, F(1)=1) using a recursive function.',
      'One integer n.', 'Print F(n).', '0 <= n <= 30',
      ['6', '0', '10'], lambda s: str(fib_term(ints(s)[0])),
      'fib(n) = fib(n-1) + fib(n-2) with base cases fib(0)=0, fib(1)=1.', 'F(6) = 8.'),

    # ---------------- Hard (10) ----------------
    P(CAT, 'py-quick-sort', 'Quick Sort', 'Searching and Sorting', 'Hard',
      'Read n, then n integers. Sort ascending using quick sort logic and print the sorted list.',
      'First line: n. Second line: n integers.', 'Print sorted list, space-separated.',
      '1 <= n <= 10^4', ['6\n9 3 7 1 8 2', '5\n5 5 2 9 1'],
      lambda s: ' '.join(map(str, sorted(ints(s)[1:]))),
      'Pick a pivot, partition smaller/larger, recurse on both sides.', '9 3 7 1 8 2 becomes 1 2 3 7 8 9.'),
    P(CAT, 'py-merge-sorted-lists', 'Merge Two Sorted Lists', 'Lists and Tuples', 'Hard',
      'Read n and a sorted list, then m and a sorted list. Print the merged sorted list.',
      'Line 1: n. Line 2: n integers. Line 3: m. Line 4: m integers.', 'Print merged list, space-separated.',
      '1 <= n, m <= 10^4', ['3\n1 4 7\n3\n2 3 9', '2\n5 6\n2\n1 2'],
      lambda s: ' '.join(map(str, sorted(ints(s)[1:1 + ints(s)[0]] + ints(s)[2 + ints(s)[0]:]))),
      'Merge with two pointers, always taking the smaller front element.', '1 4 7 and 2 3 9 merge to 1 2 3 4 7 9.'),
    P(CAT, 'py-longest-word', 'Longest Word in a Sentence', 'Strings', 'Hard',
      'Read a sentence and print its longest word. If lengths tie, print the first longest word.',
      'One line of text.', 'Print the longest word.', '1 <= length <= 1000',
      ['the quick brown fox jumps', 'a bb cc dd', 'I love programming so much'],
      lambda s: max(s.split(), key=len),
      'max(words, key=len) returns the first longest on ties.', '"programming" (11 letters) is longest.'),
    P(CAT, 'py-password-validator', 'Password Validator', 'Strings', 'Hard',
      'Read a password and print "Valid" only if it has at least 8 characters, one uppercase letter, one digit, and one special character from @$%!.',
      'One word: the password.', 'Print Valid or Invalid.', '1 <= length <= 100',
      ['Pass123@', 'password', 'Short1@'],
      lambda s: 'Valid' if _valid_pw(s.strip()) else 'Invalid',
      'Check each rule separately with any()/isupper()/isdigit() scans.', 'Pass123@ has length 8, P, digits and @.'),
    P(CAT, 'py-student-records-dict', 'Student Records Lookup', 'Dictionaries and Sets', 'Hard',
      'Read n student records (name and marks per line), then a name to look up. Print the marks, or "Not Found".',
      'Line 1: n. Next n lines: name marks. Last line: name to find.', 'Print marks or Not Found.',
      '1 <= n <= 1000', ['3\nAsha 85\nRavi 90\nMeena 78\nRavi', '2\nSam 60\nKim 72\nZara'],
      lambda s: _lookup(s),
      'Store records in a dict {name: marks}; dict lookup answers the query.', 'Ravi -> 90.'),
    P(CAT, 'py-oop-library', 'Library Book Class Operations', 'OOP Concepts', 'Hard',
      'Model a library: read total books, then operations ADD title / BORROW title / RETURN title until END. Print the number of available books at the end.',
      'First line: total books. Then operation lines, ending with END.', 'Print available book count.',
      'Ops <= 1000', ['2\nBORROW Dune\nADD Hobbit\nRETURN Dune\nEND', '1\nBORROW X\nBORROW X\nEND'],
      lambda s: str(_library_ops(s)),
      'Use a set for available titles; ADD adds, BORROW removes if present, RETURN adds back.', 'Start 2, borrow 1, add 1, return 1 -> 3 available.'),
    P(CAT, 'py-tower-of-hanoi', 'Tower of Hanoi Moves', 'Recursion', 'Hard',
      'Read n (number of disks). Print the optimal Tower of Hanoi moves from peg A to peg C using peg B, one per line as "Move disk k from X to Y".',
      'One integer n.', 'Print 2^n - 1 move lines.', '1 <= n <= 10',
      ['2', '1', '3'], lambda s: '\n'.join(_hanoi(ints(s)[0])),
      'Recursively move n-1 disks to helper, move largest, then n-1 to target.', 'n=2: A->B, A->C, B->C.'),
    P(CAT, 'py-matrix-transpose', 'Matrix Transpose', 'Lists and Tuples', 'Hard',
      'Read rows and columns, then the matrix. Print its transpose.',
      'Line 1: rows cols. Next rows lines: matrix values.', 'Print transposed matrix, one row per line.',
      '1 <= rows, cols <= 20', ['2 3\n1 2 3\n4 5 6', '3 2\n10 20\n30 40\n50 60'],
      lambda s: _transpose(s),
      'Build rows of the transpose by taking column j of the original: [row[j] for row in matrix].', '2x3 matrix transposes to 3x2.'),
    P(CAT, 'py-spiral-matrix', 'Spiral Order of Matrix', 'Lists and Tuples', 'Hard',
      'Read rows and columns, then the matrix. Print all elements in spiral (clockwise) order, space-separated.',
      'Line 1: rows cols. Next rows lines: matrix values.', 'Print elements in spiral order in one line.',
      '1 <= rows, cols <= 20', ['3 3\n1 2 3\n4 5 6\n7 8 9', '2 4\n1 2 3 4\n5 6 7 8'],
      lambda s: ' '.join(map(str, _spiral(s))),
      'Peel one layer at a time: top row, right column, bottom row, left column; shrink bounds.', '3x3 spiral: 1 2 3 6 9 8 7 4 5.'),
    P(CAT, 'py-kth-largest', 'Kth Largest Element', 'Searching and Sorting', 'Hard',
      'Read n, k, then n integers (k is 1-based). Print the kth largest element.',
      'Line 1: n k. Line 2: n integers.', 'Print the kth largest.', '1 <= k <= n <= 10^5',
      ['6 3\n3 2 1 5 6 4', '5 1\n10 20 30 40 50'],
      lambda s: str(sorted(ints(s)[2:], reverse=True)[ints(s)[1] - 1]),
      'Sort descending and pick index k-1 (or use a heap of size k).', '3rd largest of 3 2 1 5 6 4 is 4.'),
]


def _word_freq(s):
    counts = {}
    for w in s.split():
        counts[w] = counts.get(w, 0) + 1
    return list(counts.items())


def _bin_search(vals):
    n, arr, target = vals[0], vals[1:1 + vals[0]], vals[1 + vals[0]]
    lo, hi = 0, n - 1
    while lo <= hi:
        mid = (lo + hi) // 2
        if arr[mid] == target:
            return mid
        if arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return -1


def _valid_pw(pw):
    return (len(pw) >= 8 and any(c.isupper() for c in pw)
            and any(c.isdigit() for c in pw)
            and any(c in '@$%!' for c in pw))


def _lookup(s):
    lines = s.strip().splitlines()
    lines = [l for l in lines if l.strip()]
    n = int(lines[0])
    records = {}
    for line in lines[1:1 + n]:
        parts = line.split()
        records[parts[0]] = parts[1]
    query = lines[1 + n].split()[0]
    return records.get(query, 'Not Found')


def _library_ops(s):
    lines = [l.strip() for l in s.strip().splitlines() if l.strip()]
    available = set()
    # Initial total given as count; titles of initial books are unknown, so
    # model availability as: initial count + added - borrowed(present).
    count = int(lines[0])
    added = set()
    for line in lines[1:]:
        if line == 'END':
            break
        parts = line.split(None, 1)
        if len(parts) < 2:
            continue
        op, title = parts[0], parts[1]
        if op == 'ADD':
            if title not in added:
                added.add(title); count += 1
        elif op == 'BORROW':
            if title in added:
                added.discard(title); count -= 1
            elif count > 0:
                count -= 1
        elif op == 'RETURN':
            if title not in added:
                added.add(title); count += 1
    return count


def _hanoi(n):
    moves = []

    def rec(k, src, dst, aux):
        if k == 0:
            return
        rec(k - 1, src, aux, dst)
        moves.append(f"Move disk {k} from {src} to {dst}")
        rec(k - 1, aux, dst, src)

    rec(n, 'A', 'C', 'B')
    return moves


def _matrix(s):
    lines = [l for l in s.strip().splitlines() if l.strip()]
    r, c = map(int, lines[0].split())
    return r, c, [list(map(int, lines[i + 1].split())) for i in range(r)]


def _transpose(s):
    r, c, m = _matrix(s)
    return '\n'.join(' '.join(str(m[i][j]) for i in range(r)) for j in range(c))


def _spiral(s):
    r, c, m = _matrix(s)
    out = []
    top, bottom, left, right = 0, r - 1, 0, c - 1
    while top <= bottom and left <= right:
        for j in range(left, right + 1):
            out.append(m[top][j])
        top += 1
        for i in range(top, bottom + 1):
            out.append(m[i][right])
        right -= 1
        if top <= bottom:
            for j in range(right, left - 1, -1):
                out.append(m[bottom][j])
            bottom -= 1
        if left <= right:
            for i in range(bottom, top - 1, -1):
                out.append(m[i][left])
            left += 1
    return out


PROBLEMS = ROWS
