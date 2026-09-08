"""Small, explicit mathematical grammar. Never evaluate submitted Python code."""

import ast
import re
from dataclasses import dataclass

import sympy as sp

SYMBOL_NAMES = ("x", "y", "z", "a", "b", "c", "n", "s")
OPERATIONS = ("simplify", "factor", "expand", "differentiate", "integrate", "solve", "evaluate")
FUNCTIONS = {
    "sin": (sp.sin, (1,)), "cos": (sp.cos, (1,)), "tan": (sp.tan, (1,)),
    "asin": (sp.asin, (1,)), "acos": (sp.acos, (1,)), "atan": (sp.atan, (1,)),
    "sinh": (sp.sinh, (1,)), "cosh": (sp.cosh, (1,)), "tanh": (sp.tanh, (1,)),
    "exp": (sp.exp, (1,)), "log": (sp.log, (1, 2)), "sqrt": (sp.sqrt, (1,)),
    "abs": (sp.Abs, (1,)), "Abs": (sp.Abs, (1,)), "gamma": (sp.gamma, (1,)),
    "zeta": (sp.zeta, (1, 2)), "erf": (sp.erf, (1,)),
    "conjugate": (sp.conjugate, (1,)), "re": (sp.re, (1,)), "im": (sp.im, (1,)),
}
NUMBER = re.compile(r"(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?\Z")


class InputError(ValueError):
    pass


@dataclass
class Parsed:
    expression: sp.Expr
    input_latex: str
    symbols: dict
    denominators: list


class Parser:
    def __init__(self, domain):
        self.symbols = {name: sp.Symbol(name, **{domain: True}) for name in SYMBOL_NAMES}
        self.constants = {"pi": sp.pi, "e": sp.E, "E": sp.E, "i": sp.I, "I": sp.I}
        self.denominators = []
        self.source = ""

    def parse_part(self, text):
        self.source = text.strip().replace("^", "**")
        try:
            tree = ast.parse(self.source, mode="eval")
        except (SyntaxError, ValueError, RecursionError) as exc:
            raise InputError("Use plain mathematics with explicit multiplication, for example 2*z^2 + sin(z).") from exc
        if sum(1 for _ in ast.walk(tree)) > 120:
            raise InputError("The expression has too many parts (maximum 120 syntax nodes).")
        return self.visit(tree.body, 0)

    def visit(self, node, depth):
        if depth > 24:
            raise InputError("The expression is nested too deeply (maximum 24 levels).")
        if isinstance(node, ast.Constant):
            token = ast.get_source_segment(self.source, node) or ""
            if type(node.value) not in (int, float) or not NUMBER.fullmatch(token):
                raise InputError("Only decimal numbers, allowed symbols and mathematical functions are accepted.")
            if len(token) > 50:
                raise InputError("Number literals may contain at most 50 characters.")
            exponent = re.search(r"[eE]([+-]?\d+)$", token)
            if exponent and abs(int(exponent.group(1))) > 100:
                raise InputError("Scientific notation exponents must be between -100 and 100.")
            return sp.Rational(token)
        if isinstance(node, ast.Name):
            if node.id in self.symbols:
                return self.symbols[node.id]
            if node.id in self.constants:
                return self.constants[node.id]
            raise InputError(f"Unknown symbol '{node.id}'. Use x, y, z, a, b, c, n, s, pi, e or i.")
        if isinstance(node, ast.UnaryOp) and isinstance(node.op, (ast.UAdd, ast.USub)):
            value = self.visit(node.operand, depth + 1)
            return value if isinstance(node.op, ast.UAdd) else sp.Mul(-1, value, evaluate=False)
        if isinstance(node, ast.BinOp) and isinstance(node.op, (ast.Add, ast.Sub, ast.Mult, ast.Div, ast.Pow)):
            left, right = self.visit(node.left, depth + 1), self.visit(node.right, depth + 1)
            if isinstance(node.op, ast.Add):
                return sp.Add(left, right, evaluate=False)
            if isinstance(node.op, ast.Sub):
                return sp.Add(left, sp.Mul(-1, right, evaluate=False), evaluate=False)
            if isinstance(node.op, ast.Mult):
                return sp.Mul(left, right, evaluate=False)
            if isinstance(node.op, ast.Div):
                if right.is_zero is True:
                    raise InputError("Division by zero is undefined.")
                self.denominators.append(right)
                return sp.Mul(left, sp.Pow(right, -1, evaluate=False), evaluate=False)
            # Keep numeric exponent size bounded, including arithmetic such as 2^(500+501).
            if right.is_number:
                checked = sp.simplify(right)
                if checked.is_finite is False or checked.is_real is False:
                    raise InputError("Constant exponents must be finite real numbers.")
                magnitude = sp.Abs(checked)
                if magnitude.is_number and (magnitude > 1000) is sp.true:
                    raise InputError("Constant exponents must have magnitude at most 1000.")
                if checked.is_negative is True:
                    self.denominators.append(left)
            return sp.Pow(left, right, evaluate=False)
        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name) or node.func.id not in FUNCTIONS or node.keywords:
                raise InputError("Only named mathematical functions with positional arguments are accepted.")
            func, arities = FUNCTIONS[node.func.id]
            if len(node.args) not in arities:
                raise InputError(f"{node.func.id} accepts {' or '.join(map(str, arities))} argument(s).")
            args = [self.visit(arg, depth + 1) for arg in node.args]
            # Retain input structure, including poles that automatic simplification could erase.
            if node.func.id == "sqrt":
                return sp.Pow(args[0], sp.Rational(1, 2), evaluate=False)
            return func(*args, evaluate=False)
        raise InputError("Unsupported notation. Attributes, indexing, code, strings and containers are not allowed.")


def validate_request(data):
    if not isinstance(data, dict):
        raise InputError("The request must be a JSON object.")
    if set(data) - {"expression", "operation", "variable", "domain", "precision"}:
        raise InputError("Unknown request field.")
    expression = data.get("expression")
    if not isinstance(expression, str) or not expression.strip() or len(expression) > 400:
        raise InputError("Enter an expression of 1 to 400 characters.")
    if not expression.isascii():
        raise InputError("Use plain text notation: pi, i, sqrt(z), * for multiplication and ^ for powers.")
    if data.get("operation") not in OPERATIONS:
        raise InputError("Choose simplify, factor, expand, differentiate, integrate, solve or evaluate.")
    if data.get("variable", "z") not in SYMBOL_NAMES:
        raise InputError("Choose x, y, z, a, b, c, n or s as the variable.")
    if data.get("domain", "complex") not in ("real", "complex"):
        raise InputError("Choose a real or complex symbol domain.")
    precision = data.get("precision", 30)
    if type(precision) is not int or not 15 <= precision <= 100:
        raise InputError("Precision must be a whole number from 15 to 100 decimal digits.")
    return expression.strip(), data["operation"], data.get("variable", "z"), data.get("domain", "complex"), precision


def parse_expression(text, domain="complex", operation="simplify"):
    parser = Parser(domain)
    if "=" in text:
        if text.count("=") != 1 or operation != "solve":
            raise InputError("Use one equals sign only with Solve. Other operations accept an expression.")
        lhs_text, rhs_text = text.split("=")
        lhs, rhs = parser.parse_part(lhs_text), parser.parse_part(rhs_text)
        expression = sp.Add(lhs, sp.Mul(-1, rhs, evaluate=False), evaluate=False)
        input_latex = sp.latex(sp.Eq(lhs, rhs, evaluate=False))
    else:
        expression = parser.parse_part(text)
        input_latex = sp.latex(expression)
    return Parsed(expression, input_latex, parser.symbols, parser.denominators)


def compute(data):
    text, operation, variable_name, domain, precision = validate_request(data)
    parsed = parse_expression(text, domain, operation)
    expression, variable = parsed.expression, parsed.symbols[variable_name]
    assumptions = [f"All input symbols are {domain}; no positivity or integer assumptions are added."]
    warnings = ["A computer algebra result under the stated assumptions is not a formally verified proof."]
    if domain == "complex":
        warnings.append("Logarithms, roots and noninteger powers use principal complex branches; branch cuts and singularities still apply.")
    else:
        warnings.append("The real domain constrains symbols and the Solve search set; function values can still be complex.")
    denominators = list(dict.fromkeys(parsed.denominators))
    for denominator in denominators:
        reduced = sp.simplify(denominator)
        if reduced.is_zero is True:
            raise InputError("The original expression contains a zero denominator.")
        if reduced.is_zero is not False:
            assumptions.append(f"Original domain restriction: {sp.sstr(reduced)} != 0.")
    if denominators:
        warnings.append("Original denominator restrictions remain in force even if a transformation cancels a factor.")
    status = "symbolic"
    methods = {
        "simplify": "SymPy simplify (heuristic algebraic simplification)",
        "factor": "SymPy factor (exact polynomial factorization over the default coefficient domain)",
        "expand": "SymPy expand (algebraic expansion)",
        "differentiate": "SymPy diff (symbolic derivative)",
        "integrate": "SymPy integrate (indefinite symbolic antiderivative)",
        "solve": "SymPy solveset (single equation, selected domain)",
        "evaluate": "SymPy evalf (arbitrary-precision numerical approximation)",
    }
    if operation == "simplify":
        result = sp.simplify(expression)
    elif operation == "factor":
        result = sp.factor(expression)
    elif operation == "expand":
        result = sp.expand(expression)
    elif operation == "differentiate":
        result = sp.diff(expression, variable)
        assumptions.append(f"Differentiate with respect to {variable_name}; other symbols are constant.")
    elif operation == "integrate":
        result = sp.integrate(expression, variable)
        assumptions.append(f"Integrate with respect to {variable_name}; other symbols are constant.")
        warnings.append("Indefinite integral: add an arbitrary constant + C on each connected domain where the antiderivative applies.")
    elif operation == "solve":
        solve_domain = sp.S.Reals if domain == "real" else sp.S.Complexes
        result = sp.solveset(expression, variable, domain=solve_domain)
        assumptions.append(f"Solve for {variable_name} in the {domain} numbers; a bare expression means expression = 0.")
        for denominator in denominators:
            if variable in denominator.free_symbols:
                excluded = sp.solveset(denominator, variable, domain=solve_domain)
                result = sp.Complement(result, excluded)
        if result == sp.S.EmptySet:
            warnings.append("The solution set is empty in the selected domain, under the stated restrictions.")
    else:
        if expression.free_symbols:
            raise InputError("Numerical evaluation needs a constant expression. Replace free symbols with exact values first.")
        try:
            result = expression.evalf(precision, strict=True)
        except (ValueError, ZeroDivisionError, OverflowError) as exc:
            raise InputError("This constant could not be evaluated to a finite value; inspect poles, undefined values and numeric range.") from exc
        if result.is_finite is not True:
            raise InputError("This expression does not have a finite numerical value (it may be a pole or undefined).")
        status = "numerical"
        warnings.append(f"Requested precision: {precision} significant decimal digits. This is an approximation, not a certified error bound or proof.")
    if result.has(sp.Integral, sp.Derivative, sp.ConditionSet):
        status = "unresolved"
        warnings.append("The engine left part of this operation unevaluated or conditional; this is not a complete solution.")
    if result.has(sp.zoo, sp.nan, sp.oo, -sp.oo) and not isinstance(result, sp.Set):
        warnings.append("The result contains an infinity or undefined value; inspect singularities before using it.")
    result_plain, result_latex = sp.sstr(result), sp.latex(result)
    if len(result_plain) + len(result_latex) > 24000:
        raise InputError("The result is too large to display. Try a smaller expression.")
    return {
        "ok": True, "status": status,
        "input": {"plain": text, "latex": parsed.input_latex},
        "result": {"plain": result_plain, "latex": result_latex},
        "operation": operation, "variable": variable_name, "domain": domain,
        "precision": precision if operation == "evaluate" else None,
        "method": methods[operation], "assumptions": assumptions,
        "warnings": warnings, "engine": {"name": "SymPy", "version": sp.__version__},
    }
