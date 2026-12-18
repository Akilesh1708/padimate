"""JavaScript category problem bank: 15 Easy + 20 Medium + 10 Hard = 45.

DOM/Events/Todo problems are 'web' kind: students write an HTML page with
JavaScript, preview it live, and submit against static checks.
"""
import math
from routes.codearena_builder import code_problem as P, web_problem as W

CAT = 'JavaScript'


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


def _async_parallel(s):
    vals = ints(s)
    delays = vals[1:1 + vals[0]]
    order = sorted(range(len(delays)), key=lambda i: (delays[i], i))
    return '\n'.join(f"Task {i + 1} completed" for i in order)


STARTER_BUTTON = """<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Button Demo</title></head>
<body>
  <!-- TODO: add a button with id "btn" and a paragraph with id "msg" -->
  <script>
    // TODO: when the button is clicked, change the paragraph text
  </script>
</body>
</html>"""

STARTER_MOUSE = """<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Hover Demo</title></head>
<body>
  <!-- TODO: add a box div with id "box" -->
  <script>
    // TODO: on mouseover change its background colour
  </script>
</body>
</html>"""

STARTER_TODO = """<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Todo List</title></head>
<body>
  <!-- TODO: input + Add button + empty list -->
  <script>
    // TODO: on Add click, create an li with the input text and append it
  </script>
</body>
</html>"""

def _marks_avg(s):
    vals = []
    for tok in s.split():
        try:
            vals.append(int(tok))
        except ValueError:
            pass
    return f"{sum(vals) / 3:.2f}"


def _async_parallel(s):
    vals = ints(s)
    delays = vals[1:1 + vals[0]]
    order = sorted(range(len(delays)), key=lambda i: (delays[i], i))
    return '\n'.join(f"Task {i + 1} completed" for i in order)


ROWS = [
    # ---------------- Easy (15) ----------------
    P(CAT, 'js-sum-of-two-numbers', 'Sum of Two Numbers', 'Variables and Data Types', 'Easy',
      'Read two integers from stdin and print their sum.', 'Two integers separated by space.', 'Print the sum.',
      '1 <= values <= 10^6', ['6 7', '250 250'], lambda s: str(sum(ints(s))),
      'Split stdin by whitespace, convert with Number(), then add.', '6 + 7 = 13.'),
    P(CAT, 'js-rectangle-area-perimeter', 'Rectangle Area and Perimeter', 'Variables and Data Types', 'Easy',
      'Read length and breadth. Print area, then perimeter, on separate lines.', 'Two integers.', 'Area line, perimeter line.', '1 <= values <= 10^4',
      ['8 5', '3 3'], lambda s: f"{ints(s)[0] * ints(s)[1]}\n{2 * (ints(s)[0] + ints(s)[1])}",
      'area = l*b; perimeter = 2*(l+b).', '8x5 area 40, perimeter 26.'),
    P(CAT, 'js-celsius-to-fahrenheit', 'Celsius to Fahrenheit', 'Data Types', 'Easy',
      'Convert Celsius to Fahrenheit: F = C * 9/5 + 32. Print with one decimal place.', 'One integer C.', 'Print Fahrenheit (1 decimal).', '-50 <= C <= 60',
      ['30', '-20'], lambda s: f"{ints(s)[0] * 9 / 5 + 32:.1f}", 'Use toFixed(1) on the result.', '30C -> 86.0F.'),
    P(CAT, 'js-even-or-odd', 'Even or Odd', 'Conditions and Loops', 'Easy',
      'Print "Even" if the number is divisible by 2, else "Odd".', 'One integer.', 'Print Even/Odd.', '-10^9 <= n <= 10^9',
      ['15', '100'], lambda s: 'Even' if ints(s)[0] % 2 == 0 else 'Odd', 'n % 2 === 0 means even.', '15 is Odd.'),
    P(CAT, 'js-largest-of-two', 'Largest of Two Numbers', 'Conditions and Loops', 'Easy',
      'Read two integers and print the larger.', 'Two integers separated by space.', 'Print larger.', '1 <= values <= 10^6',
      ['9 2', '4 14'], lambda s: str(max(ints(s))), 'Use Math.max(a, b) or a ternary.', '14 is larger.'),
    P(CAT, 'js-multiplication-table', 'Multiplication Table', 'Conditions and Loops', 'Easy',
      'Read n and print n*1 ... n*10, one per line.', 'One integer n.', 'Print 10 lines.', '1 <= n <= 1000',
      ['6', '11'], lambda s: '\n'.join(str(ints(s)[0] * i) for i in range(1, 11)), 'for loop i = 1..10.', '6*10 = 60 last.'),
    P(CAT, 'js-sum-first-n', 'Sum of First N Numbers', 'Conditions and Loops', 'Easy',
      'Read n and print 1 + 2 + ... + n.', 'One integer n.', 'Print sum.', '1 <= n <= 10^5',
      ['7', '50'], lambda s: str(ints(s)[0] * (ints(s)[0] + 1) // 2), 'Accumulate in a loop or use n*(n+1)/2.', 'Sum to 7 is 28.'),
    P(CAT, 'js-reverse-number', 'Reverse a Number', 'Problem Solving', 'Easy',
      'Read an integer and print its digits reversed.', 'One non-negative integer.', 'Print reversed number.', '0 <= n <= 10^9',
      ['409', '80'], lambda s: str(int(s.strip()[::-1] or '0')), 'String reverse or % 10 loop.', '409 -> 904.'),
    P(CAT, 'js-count-digits', 'Count Digits', 'Problem Solving', 'Easy',
      'Read an integer and print its digit count (0 has 1 digit).', 'One non-negative integer.', 'Print count.', '0 <= n <= 10^18',
      ['777', '0'], lambda s: str(len(s.strip()) or 1), 'String(s).length works; handle 0.', '777 has 3 digits.'),
    P(CAT, 'js-uppercase-string', 'Convert String to Uppercase', 'Strings', 'Easy',
      'Read a single word and print it in uppercase.', 'One word.', 'Print uppercase.', '1 <= length <= 100',
      ['node', 'JavaScript'], lambda s: s.strip().upper(), 'str.toUpperCase().', '"node" -> "NODE".'),
    P(CAT, 'js-array-sum', 'Sum of Array Elements', 'Arrays', 'Easy',
      'Read n, then n integers. Print their sum using array methods.',
      'First line: n. Second line: n integers.', 'Print sum.', '1 <= n <= 10^5',
      ['5\n4 8 15 16 23', '2\n100 200'], lambda s: str(sum(ints(s)[1:])), 'arr.reduce((a, b) => a + b, 0).', 'Sum is 66.'),
    P(CAT, 'js-array-maximum', 'Maximum in an Array', 'Arrays', 'Easy',
      'Read n, then n integers. Print the maximum (Math.max).', 'First line: n. Second line: n integers.', 'Print maximum.', '1 <= n <= 10^5',
      ['6\n3 77 2 90 14 5', '3\n-4 -1 -9'], lambda s: str(max(ints(s)[1:])), 'Math.max(...arr).', 'Max is 90.'),
    P(CAT, 'js-square-arrow-function', 'Square Using an Arrow Function', 'Functions', 'Easy',
      'Define an arrow function square(n) and print square of the input.',
      'One integer n.', 'Print n squared.', '-1000 <= n <= 1000',
      ['12', '3'], lambda s: str(ints(s)[0] ** 2), 'const square = (n) => n * n;', '12*12 = 144.'),
    P(CAT, 'js-star-pattern', 'Right Triangle Star Pattern', 'Problem Solving', 'Easy',
      'Read n and print a right triangle of stars.', 'One integer n.', 'Print n lines of stars.', '1 <= n <= 50',
      ['5', '2'], lambda s: '\n'.join('*' * i for i in range(1, ints(s)[0] + 1)), 'Nested loops or "*".repeat(i).', 'Rows grow 1..n stars.'),
    P(CAT, 'js-factorial-recursive', 'Factorial Using Recursion', 'Functions', 'Easy',
      'Read n and print n! with a recursive function.', 'One integer n.', 'Print factorial.', '0 <= n <= 20',
      ['8', '4'], lambda s: str(math.factorial(ints(s)[0])), 'Base n === 0 ? 1 : n * fact(n-1).', '8! = 40320.'),

    # ---------------- Medium (20) ----------------
    P(CAT, 'js-grade-calculator', 'Grade Calculator', 'Conditions and Loops', 'Medium',
      'Read marks and print grade: A >= 90, B >= 75, C >= 60, D >= 40, else F.', 'One integer marks.', 'Print grade.', '0 <= marks <= 100',
      ['95', '44'], lambda s: 'A' if ints(s)[0] >= 90 else 'B' if ints(s)[0] >= 75 else 'C' if ints(s)[0] >= 60 else 'D' if ints(s)[0] >= 40 else 'F',
      'else-if ladder from the top band.', '95 -> A.'),
    P(CAT, 'js-leap-year', 'Leap Year Check', 'Conditions and Loops', 'Medium',
      'Print "Leap Year" if divisible by 400, or by 4 but not 100; else "Not Leap Year".', 'One integer year.', 'Print result.', '1 <= year <= 9999',
      ['2023', '2400'], lambda s: 'Leap Year' if (ints(s)[0] % 400 == 0 or (ints(s)[0] % 4 == 0 and ints(s)[0] % 100 != 0)) else 'Not Leap Year',
      'Combine % checks with && and ||.', '2400 is a leap year.'),
    P(CAT, 'js-prime-check', 'Prime Number Check', 'Problem Solving', 'Medium',
      'Print "Prime" if the number has exactly two divisors, else "Not Prime".', 'One integer n.', 'Print result.', '0 <= n <= 10^6',
      ['29', '21'], lambda s: 'Prime' if is_prime(ints(s)[0]) else 'Not Prime', 'Loop divisors up to sqrt(n).', '29 is prime.'),
    P(CAT, 'js-fibonacci-series', 'Fibonacci Series', 'Problem Solving', 'Medium',
      'Read n and print the first n Fibonacci numbers from 0, 1, space-separated.', 'One integer n.', 'Print series in one line.', '1 <= n <= 50',
      ['9', '3'], lambda s: ' '.join(str(fib_term(i)) for i in range(ints(s)[0])), 'Keep previous two values in variables.', '0 1 1 2 3 5 8 13 21.'),
    P(CAT, 'js-gcd', 'GCD of Two Numbers', 'Problem Solving', 'Medium',
      'Read two integers and print their GCD.', 'Two integers separated by space.', 'Print GCD.', '1 <= values <= 10^9',
      ['72 108', '14 21'], lambda s: str(math.gcd(*ints(s))), 'Euclidean loop with % operator.', 'gcd(72,108) = 36.'),
    P(CAT, 'js-lcm', 'LCM of Two Numbers', 'Problem Solving', 'Medium',
      'Read two integers and print their LCM.', 'Two integers separated by space.', 'Print LCM.', '1 <= values <= 10^5',
      ['9 12', '11 13'], lambda s: str(math.lcm(*ints(s))), 'lcm = a*b/gcd(a,b).', 'lcm(9,12) = 36.'),
    P(CAT, 'js-vowels-consonants', 'Count Vowels and Consonants', 'Strings', 'Medium',
      'Read a word and print vowel count and consonant count separated by a space.', 'One word.', 'Print: vowels consonants.', '1 <= length <= 1000',
      ['javascript', 'rhythm'], lambda s: f"{sum(1 for c in s.strip().lower() if c in 'aeiou')} {sum(1 for c in s.strip().lower() if c.isalpha() and c not in 'aeiou')}",
      'Loop chars; includes("aeiou") check after toLowerCase().', 'javascript: 3 vowels, 7 consonants.'),
    P(CAT, 'js-palindrome-string', 'Check Palindrome String', 'Strings', 'Medium',
      'Print "Palindrome" if the word reads the same backwards (case-insensitive), else "Not Palindrome".', 'One word.', 'Print result.', '1 <= length <= 1000',
      ['Racecar', 'node'], lambda s: 'Palindrome' if s.strip().lower() == s.strip().lower()[::-1] else 'Not Palindrome',
      'Compare with reversed string via split("").reverse().join("").', '"Racecar" is a palindrome.'),
    P(CAT, 'js-count-words', 'Count Words in a Sentence', 'Strings', 'Medium',
      'Read a full sentence (one line) and print the number of words.', 'One line of text.', 'Print word count.', '1 <= length <= 1000',
      ['Learning JavaScript is fun', 'Single'], lambda s: str(len(s.strip().split())) if s.strip() else '0', 'trim().split(/\\s+/).length.', 'Sentence has 4 words.'),
    P(CAT, 'js-array-remove-duplicates', 'Remove Duplicates from Array', 'Array Methods', 'Medium',
      'Read n, then n integers. Print deduplicated list keeping first-occurrence order.',
      'First line: n. Second line: n integers.', 'Print result, space-separated.', '1 <= n <= 10^5',
      ['6\n5 3 5 1 3 9', '4\n2 2 2 2'], lambda s: ' '.join(str(x) for x in dict.fromkeys(ints(s)[1:])),
      'Use [...new Set(arr)] or filter with indexOf.', '5 3 5 1 3 9 -> 5 3 1 9.'),
    P(CAT, 'js-second-largest-array', 'Second Largest in Array', 'Arrays', 'Medium',
      'Read n (at least 2), then n integers. Print the second largest distinct value.',
      'First line: n. Second line: n integers.', 'Print second largest distinct.', '2 <= n <= 10^5',
      ['5\n15 22 8 31 19', '4\n6 6 1 6'], lambda s: str(sorted(set(ints(s)[1:]), reverse=True)[1]),
      'Unique-sort descending, take index 1.', 'Second largest is 22.'),
    P(CAT, 'js-student-object-average', 'Student Object Average', 'Objects', 'Medium',
      'Read a student name and 3 marks (subjects). Create an object and print the average with 2 decimals.',
      'Line 1: name. Line 2: three integers.', 'Print average to 2 decimals.', '0 <= marks <= 100',
      ['Kiran\n80 90 100', 'Asha\n60 70 80'], _marks_avg,
      'Store marks in object properties, average = sum / 3.', '(80+90+100)/3 = 90.00.'),
    P(CAT, 'js-object-key-count', 'Count Distinct Object Keys', 'Objects', 'Medium',
      'Read n lines of "key value" pairs. Store them in an object and print how many distinct keys it has.',
      'First line: n. Next n lines: key value.', 'Print distinct key count.', '1 <= n <= 1000',
      ['4\nname Asha\nage 21\nname Ravi\ncity Delhi', '2\na 1\na 2'], lambda s: str(len({l.split()[0] for l in s.strip().splitlines()[1:] if l.strip()})),
      'Assign obj[key] = value repeatedly; Object.keys(obj).length is the answer.', 'Keys: name, age, city = 3.'),
    P(CAT, 'js-filter-even-sum', 'Sum of Even Numbers Using filter', 'Array Methods', 'Medium',
      'Read n, then n integers. Using filter + reduce, print the sum of even numbers.',
      'First line: n. Second line: n integers.', 'Print sum of evens.', '1 <= n <= 10^5',
      ['6\n1 2 3 4 5 6', '4\n7 9 11 13'], lambda s: str(sum(x for x in ints(s)[1:] if x % 2 == 0)),
      'arr.filter(x => x % 2 === 0).reduce((a,b)=>a+b,0).', 'Evens 2+4+6 = 12.'),
    P(CAT, 'js-map-word-frequency', 'Word Frequency with Map', 'Objects', 'Medium',
      'Read a sentence. Count words using a Map and print "word:count" lines in first-appearance order.',
      'One line of text.', 'One word:count line per distinct word.', '1 <= length <= 1000',
      ['node runs node fast', 'go go go'], lambda s: '\n'.join(f"{w}:{c}" for w, c in _word_freq(s)),
      'map.set(w, (map.get(w) || 0) + 1).', 'node:2, runs:1, fast:1.'),
    P(CAT, 'js-binary-search', 'Binary Search', 'Problem Solving', 'Medium',
      'Read n, a sorted list, and a target. Print the 0-based index or -1.', 'Line 1: n. Line 2: sorted list. Line 3: target.', 'Print index or -1.', '1 <= n <= 10^5',
      ['7\n3 6 11 18 25 30 42\n25', '4\n5 10 15 20\n99'], lambda s: str(_bin_search(ints(s))), 'Halve range with mid index each step.', '25 is at index 4.'),
    P(CAT, 'js-async-sequential', 'Async/Await Sequential Tasks', 'Async/Await', 'Medium',
      'Read n and n delays (ms). Simulate awaiting each task sequentially: print "Task i completed after {delay}ms" for i = 1..n in order.',
      'Line 1: n. Line 2: n delays.', 'Print one completion line per task, in order.', '1 <= n <= 20',
      ['3\n300 100 200', '2\n50 50'], lambda s: '\n'.join(f"Task {i + 1} completed after {d}ms" for i, d in enumerate(ints(s)[1:])),
      'Use await inside a for loop (or .then chains) so tasks run one after another.', 'Sequential order stays 1,2,3 despite delays.'),
    W(CAT, 'js-dom-button-click', 'DOM Button Click Message', 'DOM Manipulation', 'Medium',
      'Build a page with a button (id="btn") and a paragraph (id="msg"). When the button is clicked, change the paragraph text to "Button clicked!".',
      'Write a complete HTML page with a <script> using DOM APIs.', 'Clicking the button displays "Button clicked!" in the paragraph.',
      'Use getElementById and addEventListener.', STARTER_BUTTON, 'A button and paragraph; clicking shows "Button clicked!".',
      [('Button element exists', r'<button[^>]*\bid\s*=\s*["\']btn["\']'),
       ('Paragraph with id msg exists', r'<p[^>]*\bid\s*=\s*["\']msg["\']'),
       ('JavaScript selects an element by id', r'getElementById\s*\(\s*["\'](btn|msg)["\']'),
       ('Click event listener is registered', r'addEventListener\s*\(\s*["\']click["\']'),
       ('Click handler changes text content', r'(textContent|innerText|innerHTML)\s*=')],
      'document.getElementById("btn").addEventListener("click", function () { document.getElementById("msg").textContent = "Button clicked!"; });',
      'The click listener updates the paragraph textContent.'),
    W(CAT, 'js-events-mouseover', 'Events: Mouseover Colour Change', 'Events', 'Medium',
      'Build a page with a box div (id="box"). When the mouse moves over it, its background colour changes to blue.',
      'Write a complete HTML page with a <script> using event listeners.', 'Hovering the box turns its background blue.',
      'Use addEventListener with "mouseover" and change style.background.', STARTER_MOUSE, 'Hovering the box changes background to blue.',
      [('Box element with id box exists', r'<(div|p)[^>]*\bid\s*=\s*["\']box["\']'),
       ('mouseover listener is registered', r'addEventListener\s*\(\s*["\']mouseover["\']'),
       ('Handler changes background style', r'style\s*\.\s*background'),
       ('New colour is blue', r'\bblue\b')],
      'box.addEventListener("mouseover", () => { box.style.background = "blue"; });',
      'The mouseover handler sets style.background to blue.'),
    P(CAT, 'js-promise-fetch', 'Promise Fetch Simulation', 'Promises', 'Medium',
      'Read a user id. Simulate fetching a user with a Promise: print "Fetching user {id}..." then "User {id} fetched successfully".',
      'One integer: user id.', 'Print the two lines shown.', '1 <= id <= 10^6',
      ['7', '42'], lambda s: f"Fetching user {ints(s)[0]}...\nUser {ints(s)[0]} fetched successfully",
      'Wrap the async work in new Promise((resolve) => ...) and resolve in .then.', 'Two lines: fetching, then success.'),

    # ---------------- Hard (10) ----------------
    P(CAT, 'js-quick-sort', 'Quick Sort', 'Problem Solving', 'Hard',
      'Read n, then n integers. Sort ascending using quick sort logic and print the list.',
      'First line: n. Second line: n integers.', 'Print sorted list, space-separated.', '1 <= n <= 10^4',
      ['6\n23 4 19 8 31 12', '5\n6 6 1 9 3'], lambda s: ' '.join(map(str, sorted(ints(s)[1:]))),
      'Partition around a pivot and recurse on both sides.', 'Sorted ascending.'),
    P(CAT, 'js-merge-sorted-arrays', 'Merge Two Sorted Arrays', 'Arrays', 'Hard',
      'Read n and a sorted list, then m and a sorted list. Print the merged sorted list.',
      'Line 1: n. Line 2: n ints. Line 3: m. Line 4: m ints.', 'Print merged list.', '1 <= n, m <= 10^4',
      ['3\n2 5 8\n4\n1 3 6 9', '2\n10 20\n1\n15'], lambda s: ' '.join(map(str, sorted(ints(s)[1:1 + ints(s)[0]] + ints(s)[2 + ints(s)[0]:]))),
      'Two pointers take the smaller front element.', 'Merged in ascending order.'),
    P(CAT, 'js-longest-word', 'Longest Word in a Sentence', 'Strings', 'Hard',
      'Read a sentence and print the longest word (first wins ties).', 'One line of text.', 'Print longest word.', '1 <= length <= 1000',
      ['JavaScript is the language of the web', 'go to the moon'], lambda s: max(s.split(), key=len),
      'split(" ") then reduce keeping the longest.', '"JavaScript" is longest.'),
    P(CAT, 'js-password-validator', 'Password Validator', 'Strings', 'Hard',
      'Print "Valid" only if length >= 8 with an uppercase letter, a digit, and one of @$%!; else "Invalid".',
      'One word: password.', 'Print Valid / Invalid.', '1 <= length <= 100',
      ['Script@99', 'script99', 'Sc@99'], lambda s: 'Valid' if _valid_pw(s.strip()) else 'Invalid',
      'Check the four rules with regexes or character scans.', 'script99 fails uppercase/special rules.'),
    W(CAT, 'js-dom-todo-list', 'DOM Todo List', 'DOM Manipulation', 'Hard',
      'Build a todo app: a text input (id="taskInput"), an "Add" button (id="addBtn"), and an empty list (id="todoList"). Clicking Add appends the input text as a new list item and clears the input.',
      'Write a complete HTML page with a <script> using DOM APIs.', 'Typing a task and clicking Add appends it to the list.',
      'Use createElement and appendChild; clear the input after adding.', STARTER_TODO, 'New tasks appear as list items when Add is clicked.',
      [('Text input with id taskInput exists', r'<input[^>]*\bid\s*=\s*["\']taskInput["\']'),
       ('Add button with id addBtn exists', r'<button[^>]*\bid\s*=\s*["\']addBtn["\']'),
       ('List with id todoList exists', r'<(ul|ol)[^>]*\bid\s*=\s*["\']todoList["\']'),
       ('Click listener uses createElement', r'createElement\s*\('),
       ('New item is appended to the list', r'appendChild\s*\('),
       ('Input is cleared after adding', r'\.value\s*=\s*["\']{2}')],
      'On click: const li = document.createElement("li"); li.textContent = taskInput.value; todoList.appendChild(li); taskInput.value = "";',
      'Each click creates an li, appends it, and clears the input.'),
    P(CAT, 'js-promise-chain-math', 'Promise Chaining Math Pipeline', 'Promises', 'Hard',
      'Read a and b. Use a promise chain: first add them, then double the result. Print "Step 1: {a} + {b} = {sum}", "Step 2: {sum} * 2 = {double}", "Final: {double}".',
      'Two integers separated by space.', 'Print the three lines shown.', '1 <= values <= 1000',
      ['3 4', '10 20'], lambda s: f"Step 1: {ints(s)[0]} + {ints(s)[1]} = {sum(ints(s))}\nStep 2: {sum(ints(s))} * 2 = {2 * sum(ints(s))}\nFinal: {2 * sum(ints(s))}",
      'Return values from .then() so the next step receives them.', '3+4=7, doubled is 14.'),
    P(CAT, 'js-async-parallel-order', 'Async Parallel Completion Order', 'Async/Await', 'Hard',
      'Read n and n delays. Tasks start together (parallel); print "Task i completed" lines in the order they finish (shortest delay first; ties by task number).',
      'Line 1: n. Line 2: n delays.', 'Print completion lines in finishing order.', '1 <= n <= 20',
      ['4\n300 100 200 100', '3\n50 10 90'], _async_parallel,
      'Start all promises without awaiting between them; Promise.all vs sequential await changes order.', 'Delays 300,100,200,100 finish as tasks 2,4,3,1.'),
    P(CAT, 'js-matrix-transpose', 'Matrix Transpose', 'Arrays', 'Hard',
      'Read rows and columns, then the matrix. Print its transpose.',
      'Line 1: rows cols. Next rows lines.', 'Print transposed matrix.', '1 <= rows, cols <= 20',
      ['2 4\n1 2 3 4\n5 6 7 8', '3 3\n1 0 2\n0 1 3\n4 0 5'], _transpose,
      'transpose[j][i] = matrix[i][j].', '2x4 becomes 4x2.'),
    P(CAT, 'js-kth-largest', 'Kth Largest Element', 'Problem Solving', 'Hard',
      'Read n and k, then n integers. Print the kth largest element.',
      'Line 1: n k. Line 2: n integers.', 'Print kth largest.', '1 <= k <= n <= 10^5',
      ['8 2\n11 5 23 17 9 30 14 2', '4 4\n8 3 6 1'], lambda s: str(sorted(ints(s)[2:], reverse=True)[ints(s)[1] - 1]),
      'Sort descending and take index k-1.', '2nd largest is 23.'),
    P(CAT, 'js-student-records-object', 'Student Records Object Lookup', 'Objects', 'Hard',
      'Read n records as "name marks" lines into an object, then a name to look up. Print the marks or "Not Found".',
      'Line 1: n. Next n lines: name marks. Last line: name.', 'Print marks or Not Found.', '1 <= n <= 1000',
      ['3\nMeera 91\nKarthik 84\nDivya 97\nKarthik', '2\nSam 70\nAna 65\nPriya'], _lookup,
      'records[name] = marks for each line; lookup is records[query].', 'Karthik -> 84.'),
]


def _async_parallel(s):
    vals = ints(s)
    delays = vals[1:1 + vals[0]]
    order = sorted(range(len(delays)), key=lambda i: (delays[i], i))
    return '\n'.join(f"Task {i + 1} completed" for i in order)


PROBLEMS = ROWS
