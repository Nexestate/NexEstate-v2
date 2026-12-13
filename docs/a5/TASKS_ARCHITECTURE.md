# Tasks architecture (A5)

## Model

Single `tasks` table; two views:

| View | Route / UI | Scope |
|------|------------|--------|
| **כל המשימות** | `/broker/tasks` | `fetchTasks(user_id)` — all tasks for the signed-in user |
| **משימות בנכס** | Property workspace `?tab=tasks` | Same rows where `property_id` matches **or** legacy title match when `property_id` is null |

## A5 fix

Property workspace no longer filters only by `property_title` string. Primary key is `property_id`; legacy rows without `property_id` still appear when `property_title` matches the property name (read-only compatibility — no production backfill).

## Production read-only note (Dec 2025)

Remote project `ynpdtbgmbunntckqmcaf` reported `tasks` total = 0 at review time. Historical association gaps cannot be assessed until live task data exists; no automatic backfill performed.