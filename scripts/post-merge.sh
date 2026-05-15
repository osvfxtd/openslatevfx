#!/bin/bash
set -e

echo "==> Installing dependencies..."
pnpm install --no-frozen-lockfile

echo "==> Pushing database schema..."
pnpm --filter @workspace/db run push

echo "==> Seeding initial content (idempotent — skips rows that already exist)..."
pnpm --filter @workspace/scripts run seed

echo "==> Bootstrap complete."
