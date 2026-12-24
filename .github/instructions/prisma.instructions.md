# Prisma Instructions

## Prisma-Specific Guidelines

### 1. Data Modeling

* **Domain-driven model names**: keep them singular (e.g. `User`, `OrderItem`).
* **Field naming**: use `camelCase` for fields (e.g. `createdAt`, `deletedAt`).
* **IDs & keys**:

  ```prisma
  model Post {
    id    Int    @id @default(autoincrement())
    uuid  String @unique @default(uuid())
  }
  /```
* **Composite keys & uniques**:

  ```prisma
  @@id([userId, role])
  @@unique([email, tenantId])
  /```
* **Enums & constrained values**: leverage `enum` for fixed domains.
* **Soft deletes & audit**:

  ```prisma
  model Base {
    createdAt DateTime @default(now())
    updatedAt DateTime @updatedAt
    deletedAt DateTime?
  }
  /```

### 2. Indexing & Constraints

* **Single-column indexes** for frequent lookups:

  ```prisma
  @@index([email])
  /```
* **Compound indexes** for multi-field filters/sorts:

  ```prisma
  @@index([status, createdAt])
  /```
* **Full-text search** (Postgres-only):

  ```prisma
  @@index([title, content], type: Brin)  // or Gin for JSONB
  /```

### 3. Migrations

* Emit the contract with `pnpm run prisma:contract:emit`.
* Plan with `pnpm run prisma:migration:plan`, review the planned migration and apply it with `pnpm run prisma-migrate`.
* Verify the deployed schema with `pnpm run prisma:db:verify`.

### 4. Client and connection management

Inject `PrismaClientService` from `@db/prisma-client` in backend services.
Use `this.prisma.db` for native contract-backed queries.

### 5. Transactions and batch operations

Group dependent writes in a transaction:

```ts
const db = this.prisma.db;
await db.transaction(async (tx) => {
  await tx.orm.public.User.where({ id }).updateFirst({ firstName });
});
```

Use bulk mutations and limit batch sizes when appropriate.

### 6. Queries and performance

Select only needed fields and filter through the contract:

```ts
const db = this.prisma.db;
const user = await db.orm.public.User.where({ id }).select('id', 'email').first();
```

Use `readPage` for pagination and `projectFields` for dynamic projections.
Use `updateRow` for HTTP update DTOs or `updateInTransaction` inside a native
transaction. Keep `modelQueries` limited to the generic CRUD middleware.

### 7. Raw queries

Use parameterized tagged SQL through `db.raw.sql` when needed. Never concatenate
request input into SQL.

### 8. Error handling

Use error codes and SQL states from the Prisma 8 driver. The shared
`isUniqueViolation` helper detects PostgreSQL uniqueness errors. Preserve
service-level context when propagating errors.

### 9. Testing

Mock the injected service for unit tests. Use PostgreSQL integration tests for
schema-specific queries and transaction behavior.

### 10. Monitoring

Capture query latency and errors through the Prisma 8 runtime and application
logging.

### 11. Security & Best Practices

* **Never expose** raw Prisma client in HTTP controllers—wrap in a service layer.
* **Validate inputs** (e.g. with Zod) before any DB operation.
* **Least privilege** DB users: use separate roles for migrations vs. runtime.
* **Rotate credentials** and load from secure vault (AWS Secrets Manager, etc.).

### 12. Environment & Configuration

* **Centralize `DATABASE_URL`** and connection settings in `.env`.
* Keep Prisma 8 runtime and CLI versions pinned in `package.json`.
