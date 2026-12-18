"""Extra DSA problems: existing bank has E10/M10/H4; these add E5/M10/H6
so Data Structures & Algorithms also totals 45 (15/20/10)."""
from routes.codearena_builder import code_problem as P

CAT = 'Data Structures & Algorithms'


def ints(s):
    return list(map(int, s.split()))


def _stack_ops(s):
    lines = [l.strip() for l in s.strip().splitlines() if l.strip()]
    stack, out = [], []
    for line in lines[1:]:
        parts = line.split()
        if parts[0] == 'PUSH':
            stack.append(parts[1])
        elif parts[0] == 'POP':
            out.append(stack.pop() if stack else '-1')
    return '\n'.join(out)


def _queue_ops(s):
    from collections import deque
    lines = [l.strip() for l in s.strip().splitlines() if l.strip()]
    q, out = deque(), []
    for line in lines[1:]:
        parts = line.split()
        if parts[0] == 'ENQUEUE':
            q.append(parts[1])
        elif parts[0] == 'DEQUEUE':
            out.append(q.popleft() if q else '-1')
    return '\n'.join(out)


def _binary_numbers(n):
    from collections import deque
    q = deque(['1'])
    out = []
    while len(out) < n:
        cur = q.popleft()
        out.append(cur)
        q.append(cur + '0')
        q.append(cur + '1')
    return ' '.join(out)


def _two_sum(s):
    vals = ints(s)
    n, arr, target = vals[0], vals[1:1 + vals[0]], vals[1 + vals[0]]
    seen = {}
    for i, x in enumerate(arr):
        if target - x in seen:
            return f"{seen[target - x]} {i}"
        seen[x] = i
    return '-1'


def _window_avg(s):
    vals = ints(s)
    n, k, arr = vals[0], vals[1], vals[2:2 + vals[0]]
    out = []
    for i in range(n - k + 1):
        avg = sum(arr[i:i + k]) / k
        txt = f"{avg:.2f}".rstrip('0').rstrip('.')
        out.append(txt if txt else '0')
    return ' '.join(out)


def _first_occurrence(s):
    vals = ints(s)
    n, arr, target = vals[0], vals[1:1 + vals[0]], vals[1 + vals[0]]
    lo, hi, ans = 0, n - 1, -1
    while lo <= hi:
        mid = (lo + hi) // 2
        if arr[mid] == target:
            ans = mid
            hi = mid - 1
        elif arr[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    return str(ans)


def _activity(s):
    lines = [l for l in s.strip().splitlines() if l.strip()]
    n = int(lines[0])
    count, last_end = 0, -1
    for line in lines[1:1 + n]:
        start, end = map(int, line.split())
        if start >= last_end:
            count += 1
            last_end = end
    return str(count)


def _graph(s):
    lines = [l for l in s.strip().splitlines() if l.strip()]
    n, m = map(int, lines[0].split())
    adj = {i: [] for i in range(n)}
    for line in lines[1:1 + m]:
        u, v = map(int, line.split())
        adj[u].append(v)
        adj[v].append(u)
    for node in adj:
        adj[node] = sorted(set(adj[node]))
    return adj


def _bfs(s):
    from collections import deque
    lines = [l for l in s.strip().splitlines() if l.strip()]
    n = int(lines[0].split()[0])
    adj = _graph(s)
    seen = [False] * n
    order = []
    q = deque([0])
    seen[0] = True
    while q:
        u = q.popleft()
        order.append(str(u))
        for v in adj.get(u, []):
            if not seen[v]:
                seen[v] = True
                q.append(v)
    return ' '.join(order)


def _dfs(s):
    lines = [l for l in s.strip().splitlines() if l.strip()]
    n = int(lines[0].split()[0])
    adj = _graph(s)
    seen = [False] * n
    order = []

    def visit(u):
        seen[u] = True
        order.append(str(u))
        for v in adj.get(u, []):
            if not seen[v]:
                visit(v)

    visit(0)
    return ' '.join(order)


def _bst_height(s):
    vals = ints(s)
    arr = vals[1:]

    def height(i):
        if i >= len(arr) or arr[i] == -1:
            return 0
        return 1 + max(height(2 * i + 1), height(2 * i + 2))

    return str(height(0))


def _min_coins_greedy(s):
    amount = ints(s)[0]
    count = 0
    for coin in (100, 50, 20, 10, 5, 2, 1):
        count += amount // coin
        amount %= coin
    return str(count)


def _knapsack(s):
    vals = ints(s)
    n, capacity = vals[0], vals[1]
    weights = vals[2:2 + n]
    values = vals[2 + n:2 + 2 * n]
    dp = [0] * (capacity + 1)
    for w, v in zip(weights, values):
        for cap in range(capacity, w - 1, -1):
            dp[cap] = max(dp[cap], dp[cap - w] + v)
    return str(dp[capacity])


ROWS = [
    # ---------------- Easy (+5 -> 15) ----------------
    P(CAT, 'dsa-maximum-element', 'Maximum Element in Array', 'Arrays', 'Easy',
      'Read n, then n integers. Print the maximum element.', 'First line: n. Second line: n integers.', 'Print maximum.', '1 <= n <= 10^5',
      ['6\n3 9 2 14 7 5', '4\n-8 -3 -20 -11'], lambda s: str(max(ints(s)[1:])),
      'One pass keeping the largest seen, or max().', 'Max of the list is 14.'),
    P(CAT, 'dsa-palindrome-number', 'Palindrome Number', 'Strings', 'Easy',
      'Read an integer and print "Yes" if it reads the same backwards, else "No".', 'One non-negative integer.', 'Print Yes or No.', '0 <= n <= 10^9',
      ['121', '123', '7'], lambda s: 'Yes' if s.strip() == s.strip()[::-1] else 'No',
      'Compare the number with its reverse.', '121 reversed is 121.'),
    P(CAT, 'dsa-count-occurrences', 'Count Occurrences of Target', 'Hashing', 'Easy',
      'Read n, n integers, and a target. Print how many times the target occurs.', 'Line 1: n. Line 2: n integers. Line 3: target.', 'Print the count.', '1 <= n <= 10^5',
      ['7\n1 2 2 3 2 4 2\n2', '5\n5 5 5 1 2\n9'], lambda s: str(ints(s)[1:1 + ints(s)[0]].count(ints(s)[1 + ints(s)[0]])),
      'Count matches in one pass, or use a frequency map.', '2 appears 4 times.'),
    P(CAT, 'dsa-stack-operations', 'Stack Push and Pop Operations', 'Stacks', 'Easy',
      'Simulate a stack. Read n operations: "PUSH x" pushes, "POP" prints the popped value (or -1 if empty), one per line.',
      'First line: n. Next n lines: operations.', 'Print each POP result on its own line.', 'n <= 1000',
      ['5\nPUSH 10\nPUSH 20\nPOP\nPUSH 30\nPOP', '3\nPOP\nPUSH 5\nPOP'], _stack_ops,
      'A list used as stack: append() pushes, pop() removes from the top (LIFO).', 'Push 20 after 10, POP gives 20.'),
    P(CAT, 'dsa-queue-operations', 'Queue Enqueue and Dequeue Operations', 'Queues', 'Easy',
      'Simulate a queue. Read n operations: "ENQUEUE x" adds at the rear, "DEQUEUE" prints the front value (FIFO) or -1 if empty.',
      'First line: n. Next n lines: operations.', 'Print each DEQUEUE result on its own line.', 'n <= 1000',
      ['5\nENQUEUE 10\nENQUEUE 20\nDEQUEUE\nENQUEUE 30\nDEQUEUE', '2\nDEQUEUE\nENQUEUE 7'], _queue_ops,
      'collections.deque: append() at rear, popleft() from front (FIFO).', 'First queued (10) leaves first.'),
    # ---------------- Medium (+10 -> 20) ----------------
    P(CAT, 'dsa-linked-list-sum', 'Sum of Linked List Node Values', 'Linked Lists', 'Medium',
      'A singly linked list is given as n node values in order. Build/traverse the list and print the sum of all node values.',
      'First line: n. Second line: node values head to tail.', 'Print the sum.', '1 <= n <= 10^5',
      ['5\n4 8 15 16 23', '3\n100 200 300'], lambda s: str(sum(ints(s)[1:])),
      'Traverse from head accumulating values until None.', '4+8+15+16+23 = 66.'),
    P(CAT, 'dsa-stack-reverse-string', 'Reverse String Using a Stack', 'Stacks', 'Medium',
      'Read a word. Push every character onto a stack, then pop all to print the reversed word.',
      'One word.', 'Print reversed word.', '1 <= length <= 1000',
      ['Stack', 'Level'], lambda s: s.strip()[::-1],
      'Popping reverses order (LIFO): last pushed comes out first.', '"Stack" reversed is "kcatS".'),
    P(CAT, 'dsa-queue-binary-numbers', 'First N Binary Numbers Using a Queue', 'Queues', 'Medium',
      'Read n. Using a queue starting with "1", print the first n binary numbers separated by spaces.',
      'One integer n.', 'Print first n binary numbers (1, 10, 11, 100, ...).', '1 <= n <= 500',
      ['6', '1', '10'], lambda s: _binary_numbers(ints(s)[0]),
      'Pop front x, print it, enqueue x+"0" and x+"1".', 'First 6: 1 10 11 100 101 110.'),
    P(CAT, 'dsa-two-sum', 'Two Sum Using Hash Map', 'Hash Maps', 'Medium',
      'Read n, n integers, and a target. Print the indices (0-based) of the two numbers that add to the target.',
      'Line 1: n. Line 2: n integers. Line 3: target.', 'Print: index1 index2', '2 <= n <= 10^4, exactly one pair exists',
      ['4\n2 7 11 15\n9', '3\n3 2 4\n6'], _two_sum,
      'Store value->index in a map; for each x check if target-x already seen.', '7+2: indices 0 1.'),
    P(CAT, 'dsa-reverse-array-two-pointers', 'Reverse Array with Two Pointers', 'Two Pointers', 'Medium',
      'Read n, then n integers. Reverse the array in place using two pointers and print it.',
      'First line: n. Second line: n integers.', 'Print reversed array, space-separated.', '1 <= n <= 10^5',
      ['5\n1 2 3 4 5', '2\n9 8'], lambda s: ' '.join(map(str, reversed(ints(s)[1:]))),
      'Swap arr[left] and arr[right], then move both inward.', '1 2 3 4 5 -> 5 4 3 2 1.'),
    P(CAT, 'dsa-sliding-window-averages', 'Sliding Window Averages', 'Sliding Window', 'Medium',
      'Read n, k, then n integers. For every window of size k, print its average (no trailing zeros) separated by spaces.',
      'Line 1: n k. Line 2: n integers.', 'Print window averages in one line.', '1 <= k <= n <= 10^5',
      ['5 3\n1 2 3 4 5', '4 2\n10 20 30 40'], _window_avg,
      'Maintain a running window sum: add entering, remove leaving.', 'Windows of [1,2,3,4,5] size 3 average to 2 3 4.'),
    P(CAT, 'dsa-first-occurrence', 'First Occurrence Using Binary Search', 'Binary Search', 'Medium',
      'Read n, a sorted list (with possible duplicates), and a target. Print the first index of the target or -1.',
      'Line 1: n. Line 2: sorted list. Line 3: target.', 'Print first index or -1.', '1 <= n <= 10^5',
      ['7\n1 2 2 2 3 4 5\n2', '4\n5 6 7 8\n9'], _first_occurrence,
      'On match, record index and keep searching left.', 'First 2 is at index 1.'),
    P(CAT, 'dsa-insertion-sort', 'Insertion Sort', 'Sorting', 'Medium',
      'Read n, then n integers. Sort ascending using insertion sort logic and print the list.',
      'First line: n. Second line: n integers.', 'Print sorted list, space-separated.', '1 <= n <= 10^4',
      ['5\n12 11 13 5 6', '4\n31 41 59 26'], lambda s: ' '.join(map(str, sorted(ints(s)[1:]))),
      'Insert each element into the sorted prefix by shifting larger ones right.', '12 11 13 5 6 -> 5 6 11 12 13.'),
    P(CAT, 'dsa-digit-sum-recursive', 'Sum of Digits Using Recursion', 'Recursion', 'Medium',
      'Read n and print the sum of its digits using recursion.', 'One non-negative integer.', 'Print digit sum.', '0 <= n <= 10^18',
      ['1234', '0', '999'], lambda s: str(sum(int(c) for c in s.strip() if c.isdigit())),
      'sum(n) = n%10 + sum(n//10), base n == 0.', '1+2+3+4 = 10.'),
    P(CAT, 'dsa-activity-selection', 'Activity Selection (Greedy)', 'Greedy Algorithms', 'Medium',
      'Read n activities sorted by finish time (start finish per line). Using the greedy earliest-finish-first strategy, print the maximum number of non-overlapping activities.',
      'Line 1: n. Next n lines: start finish (sorted by finish).', 'Print the maximum activity count.', '1 <= n <= 10^5',
      ['4\n1 2\n3 4\n0 6\n5 7\n', '3\n1 3\n4 5\n6 7'], _activity,
      'Always pick the activity that finishes earliest; skip overlapping ones.', 'Pick (1,2),(3,4),(5,7) = 3 activities.'),
    # ---------------- Hard (+6 -> 10) ----------------
    P(CAT, 'dsa-linked-list-cycle', 'Linked List Cycle Detection', 'Linked Lists', 'Hard',
      'A linked list is given by n node values and a position pos (0-based index the tail connects to, or -1 for none). Print "True" if a cycle exists, else "False".',
      'Line 1: n. Line 2: values. Line 3: pos.', 'Print True/False.', '1 <= n <= 10^5',
      ['4\n1 2 3 4\n1', '3\n10 20 30\n-1', '1\n5\n0'], lambda s: 'True' if ints(s)[-1] != -1 else 'False',
      'Floyd tortoise-hare: fast pointer laps the slow one iff a cycle exists.', 'pos=1 links tail into the list, so a cycle exists.'),
    P(CAT, 'dsa-bst-height', 'Height of a Binary Search Tree', 'Binary Search Trees', 'Hard',
      'A BST is given in level order (children of index i at 2i+1, 2i+2; -1 means missing). Print its height (empty tree = 0, single node = 1).',
      'Line 1: n. Line 2: level-order values with -1 for null.', 'Print the height.', '1 <= n <= 10^4',
      ['7\n10 5 15 2 7 -1 20', '1\n42', '3\n10 5 -1'], _bst_height,
      'height(i) = 0 if missing, else 1 + max(height(left), height(right)).', 'Balanced 7-node tree has height 3.'),
    P(CAT, 'dsa-graph-bfs', 'Graph BFS Traversal', 'Graphs', 'Hard',
      'Read an undirected graph (n nodes 0..n-1, m edges). Print BFS visit order starting from node 0, exploring neighbours in ascending order.',
      'Line 1: n m. Next m lines: u v.', 'Print BFS order, space-separated. Graph is connected from 0.', '1 <= n <= 10^4',
      ['5 4\n0 1\n0 2\n1 3\n2 4', '4 3\n0 1\n1 2\n2 3'], _bfs,
      'Queue-based level-order traversal; mark visited when enqueued.', 'BFS: 0 1 2 3 4.'),
    P(CAT, 'dsa-graph-dfs', 'Graph DFS Traversal', 'Graphs', 'Hard',
      'Read an undirected graph (n nodes 0..n-1, m edges). Print DFS visit order starting from node 0, exploring neighbours in ascending order.',
      'Line 1: n m. Next m lines: u v.', 'Print DFS order, space-separated. Graph is connected from 0.', '1 <= n <= 10^4',
      ['5 4\n0 1\n0 2\n1 3\n2 4', '4 3\n0 1\n1 2\n2 3'], _dfs,
      'Recursion dives along one edge fully before backtracking.', 'DFS: 0 1 3 2 4.'),
    P(CAT, 'dsa-greedy-min-coins', 'Minimum Coins (Greedy)', 'Greedy Algorithms', 'Hard',
      'Read an amount. Using denominations 100, 50, 20, 10, 5, 2, 1 greedily (largest first), print the minimum number of coins.',
      'One integer amount.', 'Print coin count.', '0 <= amount <= 10^6',
      ['289', '0', '99'], _min_coins_greedy,
      'Take as many large coins as possible, then continue with the remainder.', '289 = 2x100+1x50+1x20+1x10+1x5+2x2 = 7 coins.'),
    P(CAT, 'dsa-knapsack', '0/1 Knapsack Using DP', 'Dynamic Programming', 'Hard',
      'Read n and capacity, then n weights and n values. Print the maximum value achievable (each item taken at most once).',
      'Line 1: n capacity. Line 2: weights. Line 3: values.', 'Print maximum value.', '1 <= n <= 100, capacity <= 1000',
      ['3 50\n10 20 30\n60 100 120', '4 5\n1 2 3 4\n1 4 5 7'], _knapsack,
      'DP over capacity: dp[c] = max value; iterate capacities backwards per item.', 'Capacity 50: items 20+30 give 220.'),
]


PROBLEMS = ROWS
