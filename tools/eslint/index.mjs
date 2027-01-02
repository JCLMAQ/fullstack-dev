const core = '@angular/core';
const forms = '@angular/forms/signals';
const http = '@angular/common/http';

// Resolve the actual binding so a local function named form or inject is safe.
function imported(source, node, module) {
  const namespace = node?.type === 'MemberExpression' && !node.computed;
  const id = namespace ? node.object : node;
  if (id?.type !== 'Identifier') return;
  for (let scope = source.getScope(id); scope; scope = scope.upper) {
    const binding = scope.set.get(id.name);
    if (!binding) continue;
    const def = binding.defs[0];
    if (def?.type !== 'ImportBinding' || def.parent.source.value !== module)
      return;
    if (namespace && def.node.type === 'ImportNamespaceSpecifier')
      return node.property.name;
    if (!namespace) return def.node.imported?.name;
    return;
  }
}

function componentRule(message, check) {
  return {
    meta: { type: 'suggestion', schema: [], messages: { fix: message } },
    create(context) {
      const source = context.sourceCode;
      const name = (node, module = core) => imported(source, node, module);
      const report = (node) => context.report({ node, messageId: 'fix' });
      return {
        ClassDeclaration(cls) {
          if (
            !cls.decorators?.some(
              (d) => name(d.expression.callee) === 'Component',
            )
          )
            return;
          const visit = check({ cls, name, report, source });
          if (!visit) return;
          function walk(node) {
            if (
              node.type === 'ClassDeclaration' ||
              node.type === 'ClassExpression'
            )
              return;
            visit(node);
            for (const key of source.visitorKeys[node.type] ?? []) {
              const child = node[key];
              if (Array.isArray(child))
                child.forEach((item) => item && walk(item));
              else if (child) walk(child);
            }
          }
          walk(cls.body);
        },
      };
    },
  };
}

export const rules = {
  'no-api-in-component': componentRule(
    'Déplacer cet accès HTTP ou Apollo dans un service de la feature et appeler sa méthode métier.',
    ({ name, report }) => {
      const client = (token) =>
        name(token, http) === 'HttpClient' ||
        name(token, 'apollo-angular') === 'Apollo';
      return (node) => {
        if (
          node.type === 'CallExpression' &&
          ((name(node.callee) === 'inject' && client(node.arguments[0])) ||
            name(node.callee, http) === 'httpResource')
        )
          report(node);
        if (node.type === 'MethodDefinition' && node.kind === 'constructor') {
          for (const param of node.value.params) {
            const arg = param.parameter ?? param;
            if (client(arg.typeAnnotation?.typeAnnotation.typeName))
              report(arg);
          }
        }
      };
    },
  ),
  'signal-store': componentRule(
    'Exposer une méthode du SignalStore pour modifier son état avec patchState.',
    ({ name, report }) =>
      (node) => {
        if (
          node.type === 'CallExpression' &&
          name(node.callee, '@ngrx/signals') === 'patchState'
        )
          report(node);
      },
  ),
  'signal-form-schema': componentRule(
    'Extraire la validation dans un fichier *.schema.ts ou réutiliser un schéma de @fe/signalform-utilities.',
    ({ name, report }) =>
      (node) => {
        if (
          node.type !== 'CallExpression' ||
          name(node.callee, forms) !== 'form'
        )
          return;
        const schema = node.arguments[1];
        if (
          ['ArrowFunctionExpression', 'FunctionExpression'].includes(
            schema?.type,
          )
        )
          report(schema);
      },
  ),
  'no-signal-write-in-effect': componentRule(
    'Examiner cette écriture dans effect(). Pour un état dérivé, préférer computed ou linkedSignal.',
    ({ cls, name, report }) => {
      const signals = new Set(
        cls.body.body
          .filter((field) =>
            ['signal', 'linkedSignal', 'model'].includes(
              name(field.value?.callee),
            ),
          )
          .map((field) => field.key.name),
      );
      return (node) => {
        const member = node.callee;
        if (
          node.type !== 'CallExpression' ||
          !['set', 'update'].includes(member.property?.name) ||
          member.object?.object?.type !== 'ThisExpression' ||
          !signals.has(member.object.property.name)
        )
          return;
        for (let parent = node.parent; parent !== cls; parent = parent.parent) {
          if (
            ['ArrowFunctionExpression', 'FunctionExpression'].includes(
              parent.type,
            )
          ) {
            if (name(parent.parent.callee) === 'effect') report(node);
            break;
          }
        }
      };
    },
  ),
  'component-max-lines': componentRule(
    'Ce fichier dépasse 200 lignes. Examiner les responsabilités à extraire dans un composant enfant, un store ou un service.',
    ({ cls, report, source }) => {
      if (source.text.trimEnd().split('\n').length > 200) report(cls.id ?? cls);
    },
  ),
};

export const frontendRules = {
  files: ['{apps,libs}/frontend/**/*.ts'],
  ignores: ['**/*.{spec,test,generated,d}.ts', '**/*-e2e/**'],
  plugins: { agentic: { rules } },
  rules: {
    'agentic/no-api-in-component': 'error',
    'agentic/signal-store': 'error',
    'agentic/signal-form-schema': 'error',
    'agentic/no-signal-write-in-effect': 'warn',
    'agentic/component-max-lines': 'warn',
  },
};
