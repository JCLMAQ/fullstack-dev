import type { Contract, FieldInputTypes, FieldOutputTypes } from './generated/contract/contract.d';
import type { CreateInput } from '@prisma/orm-postgres/orm-client';

type Domain = Contract['domain']['namespaces'];
type Storage = Contract['storage']['namespaces'];
type Namespace = keyof Domain & keyof Storage & keyof FieldOutputTypes & keyof FieldInputTypes & string;
type ModelKey<N extends Namespace, M extends string> = N extends 'public' ? M : `${N}.${M}`;

// Public DTOs keep their existing names. Other namespaces are explicit, even
// when their model names happen to be unique in the current contract.
export type ContractModel = {
  [N in Namespace]: ModelKey<N, keyof Domain[N]['models'] & keyof FieldOutputTypes[N] & string>
}[Namespace];
export type ModelNamespace<M extends ContractModel> =
  M extends `${infer N extends Namespace}.${string}` ? N : 'public';
export type ModelName<M extends ContractModel> = M extends `${string}.${infer Name}` ? Name : M;
type Definition<M extends ContractModel> = Domain[ModelNamespace<M>]['models'][
  ModelName<M> & keyof Domain[ModelNamespace<M>]['models']
];
type Output<M extends ContractModel> = FieldOutputTypes[ModelNamespace<M>][
  ModelName<M> & keyof FieldOutputTypes[ModelNamespace<M>]
];
type Input<M extends ContractModel> = FieldInputTypes[ModelNamespace<M>][
  ModelName<M> & keyof FieldInputTypes[ModelNamespace<M>]
];

// HTTP DTOs use mutable arrays and retain the contract's list nullability.
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue | undefined };
export const DbNull = Symbol('DbNull');
export const JsonNull = Symbol('JsonNull');

type FieldCodec<M extends ContractModel, K extends PropertyKey> =
  Definition<M> extends { readonly fields: infer F }
    ? K extends keyof F ? F[K] extends { readonly type: { readonly codecId: infer C } } ? C : never : never
    : never;
type WireList<T> = T extends readonly (infer V)[] ? V[] : T;
export type ModelRow<M extends ContractModel> = {
  -readonly [K in keyof Output<M>]: FieldCodec<M, K> extends 'pg/json@1' | 'pg/jsonb@1' ? JsonValue : WireList<Output<M>[K]>;
};

type NoFields = Record<never, never>;
type Relations<M extends ContractModel> = Definition<M> extends { readonly relations: infer R } ? R : NoFields;
type RelationName<M extends ContractModel> = { [K in keyof Relations<M>]: Relations<M>[K] extends never ? never : K }[keyof Relations<M>] & string;
type RelatedModel<M extends ContractModel, K extends RelationName<M>> =
  Relations<M>[K] extends { readonly to: { readonly namespace: infer NS; readonly model: infer Name extends string } }
    ? { [N in Namespace]: NS extends N ? ModelKey<N, Name> : never }[Namespace] & ContractModel
    : never;
type IsMany<M extends ContractModel, K extends RelationName<M>> =
  Relations<M>[K] extends { readonly cardinality: '1:N' | 'N:M' } ? true : false;
type IsNullable<M extends ContractModel, K extends RelationName<M>> =
  Relations<M>[K] extends { readonly nullable: true } ? true : false;

type ScalarInput<T> = T extends Date ? Date | string : T;
type Filter<T> = ScalarInput<T> | ({
  equals?: ScalarInput<T>;
  not?: Filter<T>;
  in?: NonNullable<ScalarInput<T>>[];
  notIn?: NonNullable<ScalarInput<T>>[];
} & (NonNullable<T> extends string | number | Date ? {
  lt?: ScalarInput<T>;
  lte?: ScalarInput<T>;
  gt?: ScalarInput<T>;
  gte?: ScalarInput<T>;
} : NoFields) & (string extends NonNullable<T> ? {
  contains?: string;
  startsWith?: string;
  endsWith?: string;
  mode?: 'default' | 'insensitive';
} : NoFields));

type RelationFilter<M extends ContractModel, K extends RelationName<M>> =
  IsMany<M, K> extends true
    ? { some?: WhereDto<RelatedModel<M, K>>; none?: WhereDto<RelatedModel<M, K>>; every?: WhereDto<RelatedModel<M, K>> }
    : WhereDto<RelatedModel<M, K>> | null | { is?: WhereDto<RelatedModel<M, K>> | null; isNot?: WhereDto<RelatedModel<M, K>> | null };

export type WhereDto<M extends ContractModel> = {
  -readonly [K in keyof Output<M>]?: Filter<ModelRow<M>[K]>;
} & {
  -readonly [K in RelationName<M>]?: RelationFilter<M, K>;
} & {
  AND?: WhereDto<M> | WhereDto<M>[];
  OR?: WhereDto<M>[];
  NOT?: WhereDto<M> | WhereDto<M>[];
};

type Tables<M extends ContractModel> = Storage[ModelNamespace<M>]['entries']['table'];
type Table<M extends ContractModel> = Definition<M> extends { readonly storage: { readonly table: infer T extends keyof Tables<M> } }
  ? Tables<M>[T] : never;
type UniqueColumns<T> =
  (T extends { readonly primaryKey: { readonly columns: infer K extends readonly string[] } } ? K : never) |
  (T extends { readonly uniques: readonly (infer U)[] } ? U extends { readonly columns: infer K extends readonly string[] } ? K : never : never) |
  (T extends { readonly indexes: readonly (infer I)[] } ? I extends { readonly unique: true; readonly columns: infer K extends readonly string[] } ? K : never : never);
type JoinColumns<C extends readonly string[]> = C extends readonly [infer F extends string, ...infer R extends string[]]
  ? R extends [] ? F : `${F}_${JoinColumns<R>}` : never;
type KeyValues<M extends ContractModel, C extends readonly string[]> = {
  [K in C[number] & keyof Output<M>]-?: NonNullable<Output<M>[K]>;
};
type UniqueKey<M extends ContractModel, C extends readonly string[]> =
  C extends readonly [string] ? KeyValues<M, C> : { [K in JoinColumns<C>]: KeyValues<M, C> };
type UniqueKeys<M extends ContractModel, C = UniqueColumns<Table<M>>> = C extends readonly string[] ? UniqueKey<M, C> : never;
export type WhereUniqueDto<M extends ContractModel> = WhereDto<M> & UniqueKeys<M>;

type SortDirection = 'asc' | 'desc';
export type OrderDto<M extends ContractModel> = {
  -readonly [K in keyof Output<M>]?: SortDirection | { sort: SortDirection; nulls?: 'first' | 'last' };
} & {
  -readonly [K in RelationName<M>]?: IsMany<M, K> extends true ? { _count?: SortDirection } : OrderDto<RelatedModel<M, K>>;
};

type CountSelection<M extends ContractModel> = { -readonly [K in RelationName<M>]?: boolean | { where: WhereDto<RelatedModel<M, K>> } };
export type IncludeDto<M extends ContractModel> = {
  -readonly [K in RelationName<M>]?: boolean | ListOptions<RelatedModel<M, K>>;
} & { _count?: boolean | { select: CountSelection<M> } };
export type SelectDto<M extends ContractModel> = { -readonly [K in keyof Output<M>]?: boolean } & IncludeDto<M>;

export type ListOptions<M extends ContractModel> = {
  where?: WhereDto<M>;
  orderBy?: OrderDto<M> | OrderDto<M>[];
  cursor?: WhereUniqueDto<M>;
  skip?: number;
  take?: number;
  include?: IncludeDto<M>;
  select?: SelectDto<M>;
  omit?: Partial<Record<keyof Output<M>, boolean>>;
  distinct?: keyof Output<M> | (keyof Output<M>)[];
};

type RelatedPayload<M extends ContractModel, K extends RelationName<M>, A> =
  IsMany<M, K> extends true ? ModelPayload<RelatedModel<M, K>, A>[]
    : IsNullable<M, K> extends true ? ModelPayload<RelatedModel<M, K>, A> | null : ModelPayload<RelatedModel<M, K>, A>;
type CountPayload<M extends ContractModel, V> = V extends { select: infer S }
  ? { [K in keyof S as S[K] extends false | undefined ? never : K]: number }
  : { [K in RelationName<M> as IsMany<M, K> extends true ? K : never]: number };
type IncludedPayload<M extends ContractModel, S> = {
  [K in keyof S as K extends RelationName<M> | '_count' ? S[K] extends false | undefined ? never : K : never]:
    K extends '_count' ? CountPayload<M, S[K]> : K extends RelationName<M> ? RelatedPayload<M, K, S[K]> : never;
};
type OutputRow<M extends ContractModel, A> = A extends { omit: infer S }
  ? Omit<ModelRow<M>, { [K in keyof S]: S[K] extends true ? K : never }[keyof S] & keyof ModelRow<M>>
  : ModelRow<M>;
export type ModelPayload<M extends ContractModel, A = unknown> =
  A extends { select: infer S }
    ? Pick<ModelRow<M>, { [K in keyof S & keyof ModelRow<M>]: S[K] extends true ? K : never }[keyof S & keyof ModelRow<M>]> & IncludedPayload<M, S>
    : A extends { include: infer S } ? OutputRow<M, A> & IncludedPayload<M, S>
    : OutputRow<M, A>;

type LocalFields<M extends ContractModel, K extends RelationName<M>> =
  Relations<M>[K] extends { readonly cardinality: 'N:1'; readonly on: { readonly localFields: readonly (infer F)[] } } ? F : never;
type LocalRelationFields<M extends ContractModel> = { [K in RelationName<M>]: LocalFields<M, K> }[RelationName<M>];
type NativeCreate<M extends ContractModel> = CreateInput<Contract, ModelName<M>, ModelNamespace<M>>;
type ScalarCreate<M extends ContractModel> = {
  -readonly [K in keyof NativeCreate<M> as K extends keyof Input<M> ? K : never]: FieldCodec<M, K> extends 'pg/json@1' | 'pg/jsonb@1' ? JsonValue | typeof DbNull | typeof JsonNull : ScalarInput<NativeCreate<M>[K]>;
};
type OneOrMany<M extends ContractModel, K extends RelationName<M>, T> = IsMany<M, K> extends true ? T | T[] : T;
type RelationCreate<M extends ContractModel> = {
  -readonly [K in RelationName<M>]?: {
    connect?: OneOrMany<M, K, WhereUniqueDto<RelatedModel<M, K>>>;
    create?: OneOrMany<M, K, Partial<CreateDto<RelatedModel<M, K>>>>;
    createMany?: { data: Partial<CreateDto<RelatedModel<M, K>>>[]; skipDuplicates?: boolean };
    connectOrCreate?: { where: WhereUniqueDto<RelatedModel<M, K>>; create: Partial<CreateDto<RelatedModel<M, K>>> } | { where: WhereUniqueDto<RelatedModel<M, K>>; create: Partial<CreateDto<RelatedModel<M, K>>> }[];
  };
};
export type UncheckedCreateDto<M extends ContractModel> = ScalarCreate<M> & RelationCreate<M>;

type RequiredKeys<T> = { [K in keyof T]-?: NoFields extends Pick<T, K> ? never : K }[keyof T];
type RequiredLocalFields<M extends ContractModel, K extends RelationName<M>> =
  LocalFields<M, K> & RequiredKeys<ScalarCreate<M>>;
type RelationRequirement<M extends ContractModel, K extends RelationName<M>> =
  [RequiredLocalFields<M, K>] extends [never] ? NoFields :
    Pick<ScalarCreate<M>, RequiredLocalFields<M, K>> | Required<Pick<RelationCreate<M>, K>>;
type RelationRequirements<M extends ContractModel> = [RelationName<M>] extends [never] ? NoFields :
  { [K in RelationName<M>]: (value: RelationRequirement<M, K>) => void }[RelationName<M>] extends (value: infer R) => void ? R : NoFields;
export type CreateDto<M extends ContractModel> =
  Omit<ScalarCreate<M>, LocalRelationFields<M> & keyof ScalarCreate<M>> &
  Partial<Pick<ScalarCreate<M>, LocalRelationFields<M> & keyof ScalarCreate<M>>> &
  RelationCreate<M> & RelationRequirements<M>;

type UpdateValue<T> = ScalarInput<T> | { set?: ScalarInput<T> } |
  (NonNullable<T> extends number ? { increment?: number; decrement?: number; multiply?: number; divide?: number } : never);
type RelationUpdate<M extends ContractModel> = {
  -readonly [K in RelationName<M>]?: NonNullable<RelationCreate<M>[K]> & {
    disconnect?: boolean | WhereUniqueDto<RelatedModel<M, K>> | WhereUniqueDto<RelatedModel<M, K>>[];
    set?: WhereUniqueDto<RelatedModel<M, K>>[];
    update?: UpdateDto<RelatedModel<M, K>> | { where: WhereUniqueDto<RelatedModel<M, K>>; data: UpdateDto<RelatedModel<M, K>> } | { where: WhereUniqueDto<RelatedModel<M, K>>; data: UpdateDto<RelatedModel<M, K>> }[];
    updateMany?: { where: WhereDto<RelatedModel<M, K>>; data: UpdateDto<RelatedModel<M, K>> } | { where: WhereDto<RelatedModel<M, K>>; data: UpdateDto<RelatedModel<M, K>> }[];
    delete?: boolean | WhereUniqueDto<RelatedModel<M, K>> | WhereUniqueDto<RelatedModel<M, K>>[];
    deleteMany?: WhereDto<RelatedModel<M, K>> | WhereDto<RelatedModel<M, K>>[];
  };
};
export type UpdateDto<M extends ContractModel> = { -readonly [K in keyof Input<M>]?: FieldCodec<M, K> extends 'pg/json@1' | 'pg/jsonb@1' ? JsonValue | typeof DbNull | typeof JsonNull : UpdateValue<Input<M>[K]> } & RelationUpdate<M>;
export type UpsertOptions<M extends ContractModel> = { where: WhereUniqueDto<M>; create: CreateDto<M>; update: UpdateDto<M>; include?: IncludeDto<M>; select?: SelectDto<M> };

export type OperationArgs<M extends ContractModel, O> = O extends 'findMany' | 'findFirst' ? ListOptions<M>
  : O extends 'count' ? { where?: WhereDto<M> }
  : O extends 'findUnique' | 'delete' ? { where: WhereUniqueDto<M>; include?: IncludeDto<M>; select?: SelectDto<M> }
  : O extends 'create' ? { data: CreateDto<M>; include?: IncludeDto<M>; select?: SelectDto<M> }
  : O extends 'update' ? { where: WhereUniqueDto<M>; data: UpdateDto<M>; include?: IncludeDto<M>; select?: SelectDto<M> }
  : O extends 'updateMany' ? { where?: WhereDto<M>; data: UpdateDto<M> }
  : O extends 'upsert' ? UpsertOptions<M> : never;
export type OperationResult<M extends ContractModel, A, O> = O extends 'findMany' ? ModelPayload<M, A>[]
  : O extends 'findUnique' | 'findFirst' ? ModelPayload<M, A> | null
  : O extends 'count' ? number : O extends 'updateMany' ? { count: number } : ModelPayload<M, A>;
