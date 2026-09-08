"""Regression checks for exact maths, restricted input and the actual job boundary."""

import http.client
import json
import subprocess
import threading
import unittest
from unittest.mock import patch

from kernel import InputError, compute
from server import Handler, ThreadingHTTPServer, error, run_job


def request(expression, operation="simplify", **options):
    return {"expression": expression, "operation": operation, **options}


class MathematicsTests(unittest.TestCase):
    def test_decimal_input_remains_exact(self):
        result = compute(request("0.1 + 0.2 + 1e-2"))
        self.assertEqual(result["result"]["plain"], "31/100")
        self.assertEqual(result["status"], "symbolic")

    def test_algebra_and_calculus(self):
        examples = [
            ("z^2 - 1", "factor", "(z - 1)*(z + 1)"),
            ("(z+1)^2", "expand", "z**2 + 2*z + 1"),
            ("a*sin(z)", "differentiate", "a*cos(z)"),
            ("z^2", "integrate", "z**3/3"),
        ]
        for expression, operation, expected in examples:
            with self.subTest(operation=operation):
                self.assertEqual(compute(request(expression, operation))["result"]["plain"], expected)
        integrated = compute(request("z^2", "integrate"))
        self.assertTrue(any("arbitrary constant" in note for note in integrated["warnings"]))

    def test_real_and_complex_solutions_differ(self):
        self.assertEqual(compute(request("z^2+1=0", "solve", domain="real"))["result"]["plain"], "EmptySet")
        self.assertEqual(compute(request("z^2+1=0", "solve", domain="complex"))["result"]["plain"], "{-I, I}")

    def test_domain_sensitive_simplification(self):
        self.assertEqual(compute(request("sqrt(z^2)", domain="real"))["result"]["plain"], "Abs(z)")
        self.assertEqual(compute(request("sqrt(z^2)", domain="complex"))["result"]["plain"], "sqrt(z**2)")
        complex_result = compute(request("log(z^2)"))
        self.assertEqual(complex_result["result"]["plain"], "log(z**2)")
        self.assertTrue(any("principal complex branches" in note for note in complex_result["warnings"]))

    def test_cancelled_denominator_retains_domain_restriction(self):
        result = compute(request("(z^2-1)/(z-1)"))
        self.assertEqual(result["result"]["plain"], "z + 1")
        self.assertIn("Original domain restriction: z - 1 != 0.", result["assumptions"])
        self.assertTrue(any("remain in force" in note for note in result["warnings"]))

    def test_solve_excludes_cancelled_denominators(self):
        for expression in ["(z^2-1)/(z-1)=2", "(z-1)^-1*(z-1)=z"]:
            with self.subTest(expression=expression):
                self.assertEqual(compute(request(expression, "solve"))["result"]["plain"], "EmptySet")
        self.assertEqual(compute(request("(z^2-1)/(z-1)=0", "solve"))["result"]["plain"], "{-1}")

    def test_both_equation_sides_retain_denominator_exclusions(self):
        result = compute(request("1/(z-1)=1/(z-1)", "solve", domain="real"))
        self.assertEqual(result["result"]["plain"], "Union(Interval.open(-oo, 1), Interval.open(1, oo))")

    def test_nested_and_parameter_denominators_preserved(self):
        result = compute(request("1/(1/z)"))
        self.assertEqual(result["result"]["plain"], "z")
        self.assertIn("Original domain restriction: z != 0.", result["assumptions"])
        result = compute(request("z/a=0", "solve"))
        self.assertEqual(result["result"]["plain"], "{0}")
        self.assertIn("Original domain restriction: a != 0.", result["assumptions"])

    def test_unevaluated_solution_is_explicitly_unresolved(self):
        result = compute(request("cos(z)-z", "solve"))
        self.assertEqual(result["status"], "unresolved")
        self.assertIn("ConditionSet", result["result"]["plain"])

    def test_numerical_result_has_precision_and_approximation_warning(self):
        result = compute(request("sqrt(2)", "evaluate", precision=50))
        self.assertEqual(result["status"], "numerical")
        self.assertEqual(result["precision"], 50)
        self.assertTrue(result["result"]["plain"].startswith("1.414213562373095048801688724209698"))
        self.assertTrue(any("not a certified error bound" in note for note in result["warnings"]))

    def test_exact_constants_and_complex_values(self):
        self.assertEqual(compute(request("exp(i*pi)+1"))["result"]["plain"], "0")
        result = compute(request("sqrt(-1)", "evaluate"))
        self.assertIn("I", result["result"]["plain"])

    def test_undefined_numeric_input_rejected(self):
        for expression in ["1/0", "1/(z-z)", "0^-1", "z/z-1/(z-z)"]:
            with self.subTest(expression=expression), self.assertRaises(InputError):
                compute(request(expression))
        for expression in ["z+1", "log(0)", "zeta(1)", "gamma(0)"]:
            with self.subTest(expression=expression), self.assertRaises(InputError):
                compute(request(expression, "evaluate"))


class InputBoundaryTests(unittest.TestCase):
    def test_python_capabilities_are_not_in_the_math_grammar(self):
        forbidden = [
            "__import__('os').getcwd()", "z.__class__", "z[0]", "[z]", "{'z': 1}",
            "(lambda: 1)()", "[x for x in z]", "open('anything')", "sin(z, evaluate=True)",
            "(z := 1)", "True", "None", "0x10", "1_000", "1j", "z // 2", "z % 2",
            "z < 2", "z and 1", "sin(*[z])", "'z'", "x; 1", "2z",
        ]
        for expression in forbidden:
            with self.subTest(expression=expression), self.assertRaises(InputError):
                compute(request(expression))

    def test_request_schema_is_strict(self):
        invalid = [
            None, [], {}, request(""), request("x", "launch"), request("x", unknown=True),
            request("x", variable="q"), request("x", domain="integer"),
            request("x", precision=True), request("x", precision=14), request("x", precision=101),
            request("x", precision=30.0), request("\u03c0"), request("x" * 401),
        ]
        for data in invalid:
            with self.subTest(data=data), self.assertRaises(InputError):
                compute(data)

    def test_expression_budgets_and_function_arities(self):
        invalid = [
            "sin()", "sin(z,z)", "sqrt(z,z)", "tan(z,2)", "f(z)",
            "9" * 51, "1e101", "1e-101", "z^1001", "z^(500+501)", "z^i",
            "+".join(["z"] * 45), "-" * 26 + "z",
        ]
        for expression in invalid:
            with self.subTest(expression=expression), self.assertRaises(InputError):
                compute(request(expression))

    def test_equals_requires_solve_and_one_equation(self):
        for expression, operation in [("z=1", "simplify"), ("z=1=2", "solve"), ("z==1", "solve")]:
            with self.subTest(expression=expression), self.assertRaises(InputError):
                compute(request(expression, operation))


class WorkerBoundaryTests(unittest.TestCase):
    def test_actual_isolated_worker_completes(self):
        result = run_job(request("z^2+1", "solve"))
        self.assertTrue(result["ok"], result)
        self.assertEqual(result["result"]["plain"], "{-I, I}")
        self.assertEqual(result["engine"]["name"], "SymPy")
        self.assertIsInstance(result["durationMs"], int)

    def test_worker_returns_structured_validation_error(self):
        result = run_job(request("z.__class__"))
        self.assertFalse(result["ok"])
        self.assertEqual(result["status"], "error")
        self.assertEqual(result["error"]["code"], "invalid_input")
        self.assertNotIn("Traceback", result["error"]["message"])

    def test_wall_timeout_stops_worker(self):
        result = run_job(request("z+1"), timeout=0.001)
        self.assertEqual(result["status"], "timeout")
        self.assertEqual(result["error"]["code"], "timeout")
        self.assertLess(result["durationMs"], 3000)

    def test_bad_worker_output_and_startup_failure_are_structured(self):
        with patch("server.subprocess.run", return_value=subprocess.CompletedProcess([], 0, "bad JSON", "")):
            self.assertEqual(run_job(request("1"))["error"]["code"], "engine_unavailable")
        with patch("server.subprocess.run", side_effect=OSError("not installed")):
            self.assertEqual(run_job(request("1"))["error"]["code"], "engine_unavailable")


class HttpBoundaryTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.api = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        cls.thread = threading.Thread(target=cls.api.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        cls.thread.start()
        cls.port = cls.api.server_address[1]

    @classmethod
    def tearDownClass(cls):
        cls.api.shutdown()
        cls.api.server_close()
        cls.thread.join(timeout=2)

    def fetch(self, path="/api/health", method="GET", body=None, headers=None):
        connection = http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)
        try:
            connection.request(method, path, body=body, headers=headers or {})
            response = connection.getresponse()
            return response.status, json.loads(response.read())
        finally:
            connection.close()

    def test_health_and_unknown_route(self):
        status, body = self.fetch()
        self.assertEqual(status, 200)
        self.assertEqual(body["status"], "ready")
        self.assertEqual(body["timeoutSeconds"], 5)
        self.assertEqual(self.fetch("/unknown")[0], 404)

    def test_foreign_host_and_origin_rejected(self):
        for headers, code in [({"Host": "attacker.example"}, "forbidden_host"),
                              ({"Origin": "https://attacker.example"}, "forbidden_origin")]:
            status, body = self.fetch(headers=headers)
            self.assertEqual(status, 403)
            self.assertEqual(body["error"]["code"], code)
        self.assertEqual(self.fetch(headers={"Origin": "http://127.0.0.1:5177"})[0], 200)

    def test_body_and_content_type_limits(self):
        status, body = self.fetch("/api/symbolic", "POST", "{}")
        self.assertEqual((status, body["error"]["code"]), (415, "content_type"))
        for raw, expected in [("bad JSON", 400), (" " * 8193, 413)]:
            status, _ = self.fetch("/api/symbolic", "POST", raw, {"Content-Type": "application/json"})
            self.assertEqual(status, expected)

    def test_success_and_error_http_statuses(self):
        headers = {"Content-Type": "application/json"}
        with patch("server.run_job", return_value={"ok": True, "status": "symbolic", "result": {"plain": "2", "latex": "2"}}):
            self.assertEqual(self.fetch("/api/symbolic", "POST", json.dumps(request("1+1")), headers)[0], 200)
        for code, expected in [("invalid_input", 400), ("timeout", 504), ("computation_error", 422)]:
            with self.subTest(code=code), patch("server.run_job", return_value=error(code, "test")):
                status, body = self.fetch("/api/symbolic", "POST", "{}", headers)
                self.assertEqual(status, expected)
                self.assertEqual(body["error"]["code"], code)

    def test_concurrency_budget_rejects_new_job(self):
        with patch("server.JOBS") as jobs:
            jobs.acquire.return_value = False
            status, body = self.fetch("/api/symbolic", "POST", "{}", {"Content-Type": "application/json"})
            self.assertEqual((status, body["error"]["code"]), (429, "busy"))
            jobs.release.assert_not_called()


if __name__ == "__main__":
    unittest.main()
