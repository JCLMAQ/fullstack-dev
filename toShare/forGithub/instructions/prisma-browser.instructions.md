---
description: "Guidelines for importing Prisma 8 contract types in browser/frontend vs Node.js/backend contexts"
applyTo: "**/*.ts"
---

# Prisma 8 Import Guidelines

## Frontend

Use the browser-safe contract types and enum objects:

```typescript
import type { User, Organization, Image, Phone, Address } from '@db/prisma/frontend';
import { Role, TodoState } from '@db/prisma/frontend';
```

## Backend

Use the shared model and DTO types with the injected Prisma 8 service:

```typescript
import type { User, Prisma } from '@db/prisma';
import { PrismaClientService } from '@db/prisma-client';
```

For native queries, obtain the runtime through `PrismaClientService.db`.
Use `readPage` for HTTP pagination and `projectFields` for dynamic projections.
Scope the query to the authorized records before selecting fields.

## File structure

- `libs/prisma/src/lib/generated/contract/contract.d.ts` defines the emitted contract types.
- `libs/prisma/src/lib/contract-types.ts` derives model rows and HTTP DTO types.
- `libs/prisma/src/lib/contract-models.ts` and `contract-enums.ts` export the public models and enum values.
- `libs/prisma/src/lib/contract-dtos.ts` preserves the API's DTO names.
- `libs/prisma/src/index.ts` and `browserFrontend.ts` expose browser-safe types and enums.

Run `pnpm run prisma:contract:emit` after changing the schema to regenerate the
contract and model/enum exports. Keep the runtime and database connection in the
backend.
