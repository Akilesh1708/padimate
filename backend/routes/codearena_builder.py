"""Builders for the CodeArena problem bank.

Each category module lists problems with a trusted reference solver and
sample inputs; expected outputs are computed at import (seed) time.
User code is never executed by these helpers - they only build the
problem/test metadata that ensure_seeded() stores in the database.
"""


def code_problem(category, slug, title, topic, difficulty, description,
                 input_format, output_format, constraints, inputs, solver,
                 hints, explanation):
    tests = [(str(i), str(solver(str(i)))) for i in inputs]
    return {
        'slug': slug,
        'title': title,
        'topic': topic,
        'difficulty': difficulty,
        'category': category,
        'kind': 'code',
        'description': description,
        'input_format': input_format,
        'output_format': output_format,
        'constraints': constraints,
        'samples': [{'input': tests[0][0], 'output': tests[0][1],
                     'explanation': explanation}],
        'hidden_tests': [{'input': i, 'output': o} for i, o in tests[1:]],
        'hints': hints,
        'checks': [],
    }


def web_problem(category, slug, title, topic, difficulty, description,
                input_format, output_format, constraints, starter,
                expected_output, checks, hints, explanation):
    """HTML/CSS (or DOM JavaScript) problem judged by static checks.

    checks: list of (description, regex_pattern) - patterns are matched
    case-insensitively against the submitted HTML. They stay server-side.
    """
    return {
        'slug': slug,
        'title': title,
        'topic': topic,
        'difficulty': difficulty,
        'category': category,
        'kind': 'web',
        'description': description,
        'input_format': input_format,
        'output_format': output_format,
        'constraints': constraints,
        'samples': [{'input': starter, 'output': expected_output,
                     'explanation': explanation}],
        'hidden_tests': [],
        'hints': hints,
        'checks': [{'description': d, 'pattern': p} for d, p in checks],
    }
