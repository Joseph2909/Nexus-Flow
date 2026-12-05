import assert from 'node:assert/strict';
import test from 'node:test';
import { compileFlow } from './logicCompiler.js';

const makeNode = (id) => ({
  id,
  type: 'mathOperation',
  data: { label: id },
});

test('compiles a graph in dependency order', () => {
  const plan = compileFlow({
    nodes: [makeNode('output'), makeNode('input'), makeNode('logic')],
    edges: [
      { source: 'input', target: 'logic' },
      { source: 'logic', target: 'output' },
    ],
  });

  assert.deepEqual(plan.map((step) => step.id), ['input', 'logic', 'output']);
  assert.deepEqual(plan[2].dependsOn, ['logic']);
});

test('keeps independent steps in their saved order when possible', () => {
  const plan = compileFlow({
    nodes: [makeNode('first'), makeNode('second'), makeNode('third')],
    edges: [{ source: 'first', target: 'third' }],
  });

  assert.deepEqual(plan.map((step) => step.id), ['first', 'second', 'third']);
});

test('rejects connections that reference missing nodes', () => {
  assert.throws(
    () => compileFlow({
      nodes: [makeNode('input')],
      edges: [{ source: 'input', target: 'missing' }],
    }),
    /reference existing nodes/,
  );
});

test('rejects cyclic graphs', () => {
  assert.throws(
    () => compileFlow({
      nodes: [makeNode('first'), makeNode('second')],
      edges: [
        { source: 'first', target: 'second' },
        { source: 'second', target: 'first' },
      ],
    }),
    /contains a cycle/,
  );
});
