import { buildSchema, graphqlSync, type GraphQLResolveInfo } from 'graphql';
import { selection } from './graphql-selection';

describe('selection', () => {
  it('merges aliases and respects directives inside named fragments', () => {
    const schema = buildSchema(`
      type Query { user: User }
      type User { profile: Profile }
      type Profile { id: ID, name: String, email: String }
    `);
    let selected;
    const result = graphqlSync({
      schema,
      source: `
        query ($hide: Boolean!) {
          user { a: profile { id } b: profile { ...Details } }
        }
        fragment Details on Profile { name email @skip(if: $hide) }
      `,
      variableValues: { hide: true },
      rootValue: {
        user(_: unknown, __: unknown, info: GraphQLResolveInfo) {
          selected = selection(info).child('profile')?.scalars(['id', 'name', 'email']);
          return {};
        },
      },
    });
    expect(result.errors).toBeUndefined();
    expect(selected).toEqual({ id: true, name: true });
  });
});
