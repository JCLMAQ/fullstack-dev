import { UnauthorizedException } from '@nestjs/common';
import {
  getNamedType,
  isObjectType,
  type GraphQLResolveInfo,
  type GraphQLOutputType,
} from 'graphql';
import { collectSubfields, type FieldDetails, type FieldDetailsList, type FragmentDetails } from 'graphql/execution/collectFields';

// GraphQL merges repeated selections by response key. Regroup aliases by
// schema name so all their subfields are loaded in a single Prisma query.
function fieldsOf(
  info: GraphQLResolveInfo,
  output: GraphQLOutputType,
  nodes: FieldDetailsList,
  fragments: Record<string, FragmentDetails>,
) {
  const type = getNamedType(output);
  if (!isObjectType(type)) throw new Error('Expected an object selection');
  const fields = new Map<string, FieldDetails[]>();
  const { groupedFieldSet } = collectSubfields(
    info.schema,
    fragments,
    info.variableValues,
    type,
    nodes,
    false, // hideSuggestions
  );
  for (const group of groupedFieldSet.values()) {
    const name = group[0].node.name.value;
    const existing = fields.get(name);
    if (existing) existing.push(...group);
    else fields.set(name, [...group]);
  }
  return { type, fields };
}

// Prisma needs a scalar even for a selection containing only relations or __typename.
function scalars<K extends string>(
  names: readonly K[],
  fields: ReadonlyMap<string, unknown>,
) {
  const selected: Partial<Record<K, true>> = {};
  for (const name of names) if (fields.has(name)) selected[name] = true;
  return Object.keys(selected).length ? selected : { id: true as const };
}

export function selection(
  info: GraphQLResolveInfo,
  output = info.returnType,
  nodes = info.fieldNodes,
): FieldSelection {
  const fragments = Object.fromEntries(
    Object.entries(info.fragments).map(([name, definition]) => [name, { definition }]),
  );
  return selectFields(info, output, nodes.map((node) => ({ node })), fragments);
}

function selectFields(
  info: GraphQLResolveInfo,
  output: GraphQLOutputType,
  nodes: FieldDetailsList,
  fragments: Record<string, FragmentDetails>,
): FieldSelection {
  const { type, fields } = fieldsOf(info, output, nodes, fragments);
  return {
    has: (name) => fields.has(name),
    scalars: <K extends string>(names: readonly K[]) => scalars(names, fields),
    child(name: string): FieldSelection | undefined {
      const group = fields.get(name);
      return group && selectFields(info, type.getFields()[name].type, group, fragments);
    },
  };
}

interface FieldSelection {
  has(name: string): boolean;
  scalars<K extends string>(
    names: readonly K[],
  ): Partial<Record<K, true>> | { id: true };
  child(name: string): FieldSelection | undefined;
}

export type ViewerRequest = { user?: { sub?: string } };

export function viewerId(req: ViewerRequest) {
  const id = req.user?.sub;
  if (typeof id !== 'string' || !id) throw new UnauthorizedException();
  return id;
}
