import { calculate } from '@one-more-dimension/math-core';

// A second consumer: no app source, React, DOM, canvas or server.
const expression = 'y = a*x^2';
const parameters = { a: 3 };
for (const operation of [
  { operation: 'value', x: 2 },
  { operation: 'derivative', x: 2 },
  { operation: 'integral', lower: -2, upper: 2 },
]) {
  console.log(JSON.stringify({ ...operation, result: calculate({ expression, parameters, ...operation }) }));
}
