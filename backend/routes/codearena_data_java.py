"""Java category problem bank: 15 Easy + 20 Medium + 10 Hard = 45."""
import math
from collections import Counter
from routes.codearena_builder import code_problem as P

CAT = 'Java'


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
    return records.get(lines[1 + n].split()[0], 'Not Found')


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


def _freq_sorted(s):
    counts = Counter(s.split())
    return '\n'.join(f"{w}:{c}" for w, c in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0])))


def _shape_area(s):
    lines = s.strip().splitlines()
    shape = lines[0].strip().lower()
    v = int(lines[1])
    return f"{3.14 * v * v:.2f}" if shape.startswith('c') else f"{v * v:.2f}"


ROWS = [
    # ---------------- Easy (15) ----------------
    P(CAT, 'java-print-name-age', 'Print Name and Age', 'Basic Java Programs', 'Easy',
      'Read a name (one line) and an age. Print them as shown in the sample output.',
      'Line 1: name. Line 2: age.', 'Print "Name: <name>" then "Age: <age>".',
      'Name length <= 50, 1 <= age <= 120', ['Asha\n21', 'Ravi Kumar\n30'],
      lambda s: f"Name: {s.strip().splitlines()[0].strip()}\nAge: {s.strip().splitlines()[1].strip()}",
      'Use nextLine() for the name and nextInt() for the age; mind the extra newline after nextInt in other programs.', 'Name: Asha / Age: 21.'),
    P(CAT, 'java-circle-area', 'Area of a Circle', 'Variables and Data Types', 'Easy',
      'Read the radius r (integer) and print the area using pi = 3.14, formatted to 2 decimal places.',
      'One integer: radius.', 'Print area with 2 decimal places.', '1 <= r <= 1000',
      ['5', '1', '10'], lambda s: f"{3.14 * ints(s)[0] ** 2:.2f}",
      'area = 3.14 * r * r; use printf("%.2f") or format to 2 decimals.', '3.14*5*5 = 78.50.'),
    P(CAT, 'java-even-or-odd', 'Even or Odd', 'Conditional Statements', 'Easy',
      'Read an integer and print "Even" if divisible by 2, else "Odd".', 'One integer.', 'Print Even or Odd.', '-10^9 <= n <= 10^9',
      ['10', '7'], lambda s: 'Even' if ints(s)[0] % 2 == 0 else 'Odd', 'Use if (n % 2 == 0).', '10 % 2 == 0.'),
    P(CAT, 'java-largest-of-two', 'Largest of Two Numbers', 'Conditional Statements', 'Easy',
      'Read two integers and print the larger one.', 'Two integers separated by space.', 'Print the larger integer.', '1 <= values <= 10^6',
      ['4 11', '20 3'], lambda s: str(max(ints(s))), 'Use an if-else comparison or Math.max.', 'max(4,11) = 11.'),
    P(CAT, 'java-multiplication-table', 'Multiplication Table', 'Loops', 'Easy',
      'Read n and print n*1 to n*10, one per line.', 'One integer n.', 'Print 10 lines.', '1 <= n <= 1000',
      ['4', '9'], lambda s: '\n'.join(str(ints(s)[0] * i) for i in range(1, 11)), 'for loop i = 1..10 printing n*i.', '4*1=4 ... 4*10=40.'),
    P(CAT, 'java-sum-n', 'Sum of First N Numbers', 'Loops', 'Easy',
      'Read n and print 1 + 2 + ... + n.', 'One integer n.', 'Print the sum.', '1 <= n <= 10^5',
      ['6', '100'], lambda s: str(ints(s)[0] * (ints(s)[0] + 1) // 2), 'Accumulate in a loop or use n*(n+1)/2.', '1+..+6 = 21.'),
    P(CAT, 'java-reverse-number', 'Reverse a Number', 'Loops', 'Easy',
      'Read an integer and print its digits reversed (leading zeros dropped).', 'One non-negative integer.', 'Print reversed number.', '0 <= n <= 10^9',
      ['405', '1000'], lambda s: str(int(s.strip()[::-1] or '0')), 'Repeatedly take n % 10 and build the reversed number.', '405 reversed is 504.'),
    P(CAT, 'java-count-digits', 'Count Digits in a Number', 'Loops', 'Easy',
      'Read an integer and print the count of its digits. 0 has 1 digit.', 'One non-negative integer.', 'Print digit count.', '0 <= n <= 10^18',
      ['90807', '0'], lambda s: str(len(s.strip()) or 1), 'Count by repeated n /= 10, handling n = 0 specially.', '90807 has 5 digits.'),
    P(CAT, 'java-uppercase-string', 'Convert String to Uppercase', 'Strings', 'Easy',
      'Read a single word and print it in uppercase.', 'One word.', 'Print uppercase word.', '1 <= length <= 100',
      ['java', 'CodeArena'], lambda s: s.strip().toUpperCase() if False else s.strip().upper(), 'String.toUpperCase() converts letters.', '"java" -> "JAVA".'),
    P(CAT, 'java-array-sum', 'Sum of Array Elements', 'Arrays', 'Easy',
      'Read n, then n integers into an array. Print their sum.', 'First line: n. Second line: n integers.', 'Print sum.', '1 <= n <= 10^5',
      ['4\n5 10 15 20', '3\n-2 2 7'], lambda s: str(sum(ints(s)[1:])), 'Loop over the array accumulating the total.', '5+10+15+20 = 50.'),
    P(CAT, 'java-array-maximum', 'Maximum in an Array', 'Arrays', 'Easy',
      'Read n, then n integers. Print the maximum element.', 'First line: n. Second line: n integers.', 'Print maximum.', '1 <= n <= 10^5',
      ['5\n2 8 1 12 4', '3\n-9 -2 -7'], lambda s: str(max(ints(s)[1:])), 'Initialize max with arr[0] and compare each element.', 'Max is 12.'),
    P(CAT, 'java-square-method', 'Square of a Number Using a Method', 'Methods', 'Easy',
      'Write a static method square(n) returning n*n. Read n, call the method, print the result.',
      'One integer n.', 'Print n squared.', '-1000 <= n <= 1000',
      ['8', '13'], lambda s: str(ints(s)[0] ** 2), 'static int square(int n) { return n * n; }', '8*8 = 64.'),
    P(CAT, 'java-star-pattern', 'Right Triangle Star Pattern', 'Loops', 'Easy',
      'Read n and print a right triangle of stars (row i has i stars).', 'One integer n.', 'Print n lines.', '1 <= n <= 50',
      ['3', '6'], lambda s: '\n'.join('*' * i for i in range(1, ints(s)[0] + 1)), 'Nested loops; inner loop runs i times on row i.', 'n=3: *, **, ***.'),
    P(CAT, 'java-factorial-recursive', 'Factorial Using Recursion', 'Recursion', 'Easy',
      'Read n and print n! using a recursive method.', 'One integer n.', 'Print factorial.', '0 <= n <= 20',
      ['6', '3'], lambda s: str(math.factorial(ints(s)[0])), 'Base case n == 0 returns 1; else n * factorial(n-1).', '6! = 720.'),
    P(CAT, 'java-leap-year', 'Leap Year Check', 'Conditional Statements', 'Easy',
      'Read a year and print "Leap Year" if divisible by 400, or divisible by 4 but not by 100; else "Not Leap Year".',
      'One integer: year.', 'Print Leap Year / Not Leap Year.', '1 <= year <= 9999',
      ['2020', '2100'], lambda s: 'Leap Year' if (ints(s)[0] % 400 == 0 or (ints(s)[0] % 4 == 0 and ints(s)[0] % 100 != 0)) else 'Not Leap Year',
      'Combine % checks with && and ||.', '2020 is leap; 2100 is not.'),

    # ---------------- Medium (20) ----------------
    P(CAT, 'java-grade-calculator', 'Grade Calculator', 'Conditional Statements', 'Medium',
      'Read marks and print grade: A >= 90, B >= 75, C >= 60, D >= 40, else F.', 'One integer marks.', 'Print grade letter.', '0 <= marks <= 100',
      ['76', '59'], lambda s: 'A' if ints(s)[0] >= 90 else 'B' if ints(s)[0] >= 75 else 'C' if ints(s)[0] >= 60 else 'D' if ints(s)[0] >= 40 else 'F',
      'if-else ladder from the highest band down.', '76 -> B.'),
    P(CAT, 'java-prime-check', 'Prime Number Check', 'Loops', 'Medium',
      'Read n and print "Prime" if it has exactly two divisors, else "Not Prime".', 'One integer n.', 'Print Prime / Not Prime.', '0 <= n <= 10^6',
      ['13', '15'], lambda s: 'Prime' if is_prime(ints(s)[0]) else 'Not Prime', 'Test divisors up to sqrt(n).', '13 is prime.'),
    P(CAT, 'java-fibonacci-series', 'Fibonacci Series', 'Loops', 'Medium',
      'Read n and print the first n Fibonacci numbers starting 0, 1, space-separated.', 'One integer n.', 'Print the series in one line.', '1 <= n <= 50',
      ['8', '2'], lambda s: ' '.join(str(fib_term(i)) for i in range(ints(s)[0])), 'Iterate keeping previous two values.', '0 1 1 2 3 5 8 13.'),
    P(CAT, 'java-gcd', 'GCD of Two Numbers', 'Loops', 'Medium',
      'Read two integers and print their GCD using the Euclidean algorithm.', 'Two integers separated by space.', 'Print GCD.', '1 <= values <= 10^9',
      ['54 24', '9 6'], lambda s: str(math.gcd(*ints(s))), 'While b != 0: a, b = b, a % b.', 'gcd(54,24) = 6.'),
    P(CAT, 'java-lcm', 'LCM of Two Numbers', 'Loops', 'Medium',
      'Read two integers and print their LCM.', 'Two integers separated by space.', 'Print LCM.', '1 <= values <= 10^5',
      ['8 12', '5 7'], lambda s: str(math.lcm(*ints(s))), 'LCM = a*b/GCD; use long to avoid overflow.', 'lcm(8,12) = 24.'),
    P(CAT, 'java-vowels-consonants', 'Count Vowels and Consonants', 'Strings', 'Medium',
      'Read a word and print vowel count and consonant count separated by a space.', 'One word (letters).', 'Print: vowels consonants.', '1 <= length <= 1000',
      ['education', 'sky'], lambda s: f"{sum(1 for c in s.strip().lower() if c in 'aeiou')} {sum(1 for c in s.strip().lower() if c.isalpha() and c not in 'aeiou')}",
      'charAt loop; lowercase first, vowels are aeiou.', 'education: 5 vowels, 4 consonants.'),
    P(CAT, 'java-palindrome-string', 'Check Palindrome String', 'Strings', 'Medium',
      'Read a word; print "Palindrome" if it reads the same backwards (case-insensitive), else "Not Palindrome".', 'One word.', 'Print result.', '1 <= length <= 1000',
      ['Level', 'java'], lambda s: 'Palindrome' if s.strip().lower() == s.strip().lower()[::-1] else 'Not Palindrome',
      'Two pointers from both ends, or compare with reversed string.', '"Level" is a palindrome.'),
    P(CAT, 'java-array-average', 'Average of Array Elements', 'Arrays', 'Medium',
      'Read n, then n integers. Print the average with 2 decimal places.', 'First line: n. Second line: n integers.', 'Print average to 2 decimals.', '1 <= n <= 10^5',
      ['4\n10 20 30 40', '3\n1 2 2'], lambda s: f"{sum(ints(s)[1:]) / ints(s)[0]:.2f}", 'Sum as double, divide by n, print %.2f.', '100/4 = 25.00.'),
    P(CAT, 'java-second-largest-array', 'Second Largest in Array', 'Arrays', 'Medium',
      'Read n (at least 2), then n integers. Print the second largest distinct value.', 'First line: n. Second line: n integers.', 'Print second largest distinct.', '2 <= n <= 10^5',
      ['6\n12 35 1 10 34 1', '4\n7 7 2 7'], lambda s: str(sorted(set(ints(s)[1:]), reverse=True)[1]), 'Track largest and second-largest in one pass.', 'Second largest is 34.'),
    P(CAT, 'java-string-reverse', 'Reverse a String', 'Strings', 'Medium',
      'Read a line of text and print it reversed.', 'One line of text.', 'Print reversed text.', '1 <= length <= 1000',
      ['OpenAI', 'Madam'], lambda s: s.strip()[::-1], 'Build reversal char by char from the end, or use StringBuilder.reverse().', '"OpenAI" -> "IAnepO".'),
    P(CAT, 'java-word-count', 'Count Words in a Sentence', 'Strings', 'Medium',
      'Read a full sentence (one line) and print the number of words.', 'One line of text.', 'Print word count.', '1 <= length <= 1000',
      ['Java is fun to learn', 'Hello'], lambda s: str(len(s.strip().split())) if s.strip() else '0', 'Trim, then split on whitespace and count.', 'Sentence has 5 words.'),
    P(CAT, 'java-hashmap-frequency', 'Word Frequency with HashMap', 'Collections', 'Medium',
      'Read a sentence. Using a HashMap, print "word:count" per line in order of first appearance.',
      'One line of text.', 'One word:count line per distinct word.', '1 <= length <= 1000',
      ['java code java run', 'a b a'], lambda s: '\n'.join(f"{w}:{c}" for w, c in _word_freq(s)),
      'map.getOrDefault(word, 0) + 1 per word; LinkedHashMap keeps order.', 'java:2, code:1, run:1.'),
    P(CAT, 'java-arraylist-duplicates', 'Remove Duplicates Using ArrayList', 'Collections', 'Medium',
      'Read n, then n integers. Print deduplicated list keeping first-occurrence order, space-separated.',
      'First line: n. Second line: n integers.', 'Print result list.', '1 <= n <= 10^5',
      ['7\n4 2 4 3 2 4 5', '3\n9 9 9'], lambda s: ' '.join(str(x) for x in dict.fromkeys(ints(s)[1:])),
      'Check list.contains(value) before adding.', '4 2 4 3 2 4 5 -> 4 2 3 5.'),
    P(CAT, 'java-binary-search', 'Binary Search in Java', 'Searching and Sorting', 'Medium',
      'Read n, a sorted list, and a target. Print the 0-based index or -1.', 'Line 1: n. Line 2: sorted list. Line 3: target.', 'Print index or -1.', '1 <= n <= 10^5',
      ['6\n2 5 8 12 16 23\n16', '5\n1 3 5 7 9\n4'], lambda s: str(_bin_search(ints(s))), 'Halve the range using mid = (lo+hi)/2.', '16 is at index 4.'),
    P(CAT, 'java-selection-sort', 'Selection Sort', 'Searching and Sorting', 'Medium',
      'Read n, then n integers. Sort ascending using selection sort logic and print the list.',
      'First line: n. Second line: n integers.', 'Print sorted list.', '1 <= n <= 10^4',
      ['5\n29 10 14 37 13', '4\n9 8 7 6'], lambda s: ' '.join(map(str, sorted(ints(s)[1:]))), 'For each position, find the minimum in the rest and swap.', '29 10 14 37 13 -> 10 13 14 29 37.'),
    P(CAT, 'java-bubble-sort', 'Bubble Sort', 'Searching and Sorting', 'Medium',
      'Read n, then n integers. Sort ascending using bubble sort logic and print the list.',
      'First line: n. Second line: n integers.', 'Print sorted list.', '1 <= n <= 10^4',
      ['5\n64 34 25 12 22', '4\n5 1 4 2'], lambda s: ' '.join(map(str, sorted(ints(s)[1:]))), 'Adjacent swaps bubble the largest to the end each pass.', '64 34 25 12 22 -> 12 22 25 34 64.'),
    P(CAT, 'java-inheritance-salary', 'Inheritance: Employee Salary', 'Inheritance', 'Medium',
      'A base class Employee holds basic salary. A subclass adds HRA (20% of basic) and DA (10% of basic). Read basic salary and print gross salary (basic + HRA + DA).',
      'One integer: basic salary.', 'Print gross salary as integer.', '1000 <= basic <= 10^6, divisible by 10',
      ['10000', '25000'], lambda s: str(ints(s)[0] * 13 // 10), 'Gross = basic + 0.2*basic + 0.1*basic = 1.3*basic (subclass computes additions).', '10000 -> 13000.'),
    P(CAT, 'java-safe-division', 'Safe Division with Exception Handling', 'Exception Handling', 'Medium',
      'Read two integers a and b. Print a / b (integer division) inside try-catch; if b is 0 print "Exception: Division by zero" instead.',
      'Two integers separated by space.', 'Print quotient or the exception message.', '-10^6 <= values <= 10^6',
      ['20 4', '10 0'], lambda s: 'Exception: Division by zero' if ints(s)[1] == 0 else str(ints(s)[0] // ints(s)[1] if ints(s)[0] * ints(s)[1] >= 0 else -abs(ints(s)[0]) // abs(ints(s)[1])),
      'Integer division by zero throws ArithmeticException; catch and print the message.', '20/4 = 5; division by 0 is caught.'),
    P(CAT, 'java-polymorphism-area', 'Polymorphism: Shape Areas', 'Polymorphism', 'Medium',
      'Read a shape type (circle or square) and one integer value (radius or side). Using overridden area methods, print the area with 2 decimals (pi = 3.14).',
      'Line 1: shape name. Line 2: integer value.', 'Print area to 2 decimals.', '1 <= value <= 1000',
      ['circle\n5', 'square\n7'], lambda s: _shape_area(s), 'Base class Shape with area(); Circle and Square override it.', 'Circle r=5: 3.14*25 = 78.50.'),
    P(CAT, 'java-student-class-average', 'Student Class Average', 'Classes and Objects', 'Medium',
      'Create a Student class holding n marks. Read the marks and print their average (2 decimals) via a method.',
      'First line: n. Second line: n marks.', 'Print average to 2 decimals.', '1 <= n <= 100',
      ['5\n70 80 90 60 50', '2\n45 55'], lambda s: f"{sum(ints(s)[1:]) / ints(s)[0]:.2f}", 'Store marks in the constructor; average() returns sum/n.', '350/5 = 70.00.'),

    # ---------------- Hard (10) ----------------
    P(CAT, 'java-quick-sort', 'Quick Sort', 'Searching and Sorting', 'Hard',
      'Read n, then n integers. Sort ascending using quick sort logic and print the list.',
      'First line: n. Second line: n integers.', 'Print sorted list.', '1 <= n <= 10^4',
      ['7\n33 10 55 71 29 55 11', '4\n3 3 1 2'], lambda s: ' '.join(map(str, sorted(ints(s)[1:]))), 'Partition around a pivot, recurse both sides.', 'Sorted ascending.'),
    P(CAT, 'java-merge-sorted-arrays', 'Merge Two Sorted Arrays', 'Searching and Sorting', 'Hard',
      'Read n and a sorted list, then m and a sorted list. Print the merged sorted list.',
      'Line 1: n. Line 2: n ints. Line 3: m. Line 4: m ints.', 'Print merged list, space-separated.', '1 <= n, m <= 10^4',
      ['4\n1 3 5 9\n3\n2 4 10', '2\n7 8\n2\n1 2'], lambda s: ' '.join(map(str, sorted(ints(s)[1:1 + ints(s)[0]] + ints(s)[2 + ints(s)[0]:]))),
      'Two pointers i/j take the smaller head each step.', 'Merged sorted output.'),
    P(CAT, 'java-longest-word', 'Longest Word in a Sentence', 'Strings', 'Hard',
      'Read a sentence and print the longest word (first one wins ties).', 'One line of text.', 'Print longest word.', '1 <= length <= 1000',
      ['Practice makes a person perfect', 'to be or not to be'], lambda s: max(s.split(), key=len), 'Split and scan keeping the longest.', '"Practice" (8) is longest.'),
    P(CAT, 'java-password-validator', 'Password Validator', 'Strings', 'Hard',
      'Print "Valid" only if password length >= 8 with an uppercase letter, a digit, and one of @$%!; else "Invalid".',
      'One word: password.', 'Print Valid / Invalid.', '1 <= length <= 100',
      ['Java@2024', 'java2024', 'Ja@1'], lambda s: 'Valid' if _valid_pw(s.strip()) else 'Invalid', 'Scan chars checking upper/digit/special flags plus length.', 'Java@2024 passes all rules.'),
    P(CAT, 'java-student-records-map', 'Student Records Lookup with HashMap', 'Collections', 'Hard',
      'Read n records (name marks), store in a HashMap, then read a name and print its marks or "Not Found".',
      'Line 1: n. Next n lines: name marks. Last line: name.', 'Print marks or Not Found.', '1 <= n <= 1000',
      ['3\nKiran 88\nDivya 92\nArun 75\nDivya', '2\nTom 50\nAna 61\nRaj'], lambda s: _lookup(s), 'map.put(name, marks) for each record, then map.get(query).', 'Divya -> 92.'),
    P(CAT, 'java-frequency-sort', 'Frequency Sort with Collections', 'Collections', 'Hard',
      'Read a sentence. Print "word:count" lines sorted by count descending, then word ascending.',
      'One line of text.', 'One word:count per line, sorted as specified.', '1 <= length <= 1000',
      ['b a b c a b', 'x y x'], lambda s: _freq_sorted(s), 'Count with a map, then sort entries by (-count, word).', 'b(3), a(2), c(1).'),
    P(CAT, 'java-custom-exception-age', 'Custom Exception for Age Validation', 'Exception Handling', 'Hard',
      'Read a name and an age. If age < 18, print "Exception: Age must be 18 or above"; otherwise print "Welcome, <name>".',
      'Line 1: name. Line 2: age.', 'Print exception message or welcome message.', '1 <= age <= 120',
      ['Priya\n20', 'Arun\n15'], lambda s: 'Exception: Age must be 18 or above' if int(s.strip().splitlines()[1]) < 18 else f"Welcome, {s.strip().splitlines()[0].strip()}",
      'Throw a custom exception (or catch) when age < 18 and print its message.', 'Age 15 triggers the exception.'),
    P(CAT, 'java-matrix-transpose', 'Matrix Transpose', 'Arrays', 'Hard',
      'Read rows and columns, then the matrix. Print its transpose.',
      'Line 1: rows cols. Next rows lines.', 'Print transposed matrix rows.', '1 <= rows, cols <= 20',
      ['3 2\n1 2\n3 4\n5 6', '2 2\n9 8\n7 6'], _transpose, 'transpose[j][i] = matrix[i][j].', '2x3 becomes 3x2.'),
    P(CAT, 'java-kth-largest', 'Kth Largest Element', 'Searching and Sorting', 'Hard',
      'Read n and k, then n integers. Print the kth largest element.',
      'Line 1: n k. Line 2: n integers.', 'Print kth largest.', '1 <= k <= n <= 10^5',
      ['7 4\n15 10 20 4 12 25 8', '5 5\n2 9 4 7 1'], lambda s: str(sorted(ints(s)[2:], reverse=True)[ints(s)[1] - 1]),
      'Sort descending, answer is at index k-1 (or use a min-heap of size k).', '4th largest is 12.'),
    P(CAT, 'java-spiral-matrix', 'Spiral Order of Matrix', 'Arrays', 'Hard',
      'Read rows and columns, then the matrix. Print elements in clockwise spiral order, space-separated.',
      'Line 1: rows cols. Next rows lines.', 'Print spiral order in one line.', '1 <= rows, cols <= 20',
      ['4 4\n1 2 3 4\n5 6 7 8\n9 10 11 12\n13 14 15 16', '1 5\n1 2 3 4 5'],
      lambda s: ' '.join(map(str, _spiral(s))), 'Peel layers: top row, right col, bottom row, left col.', '4x4 starts 1 2 3 4 8 12 16...'),
]


def _shape_area(s):
    lines = s.strip().splitlines()
    shape = lines[0].strip().lower()
    v = int(lines[1])
    return f"{3.14 * v * v:.2f}" if shape.startswith('c') else f"{v * v:.2f}"


PROBLEMS = ROWS
