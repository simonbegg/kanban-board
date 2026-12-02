'use client'

import { NeonPostgrestClient, fetchWithToken } from '@neon/postgrest-js'
import { getAccessToken } from '@/lib/auth/client'
export type { Database } from '@/lib/db-types'
import type { Database } from '@/lib/db-types'

// Browser client for the Neon Data API (PostgREST). Requests run as the
// `authenticated` role with the user's Neon Auth JWT; RLS limits rows to the
// signed-in user (neon/migrations/0001_init.sql).
let client: NeonPostgrestClient<Database> | null = null

export const createClient = () => {
  if (!client) {
    client = new NeonPostgrestClient<Database>({
      dataApiUrl: process.env.NEXT_PUBLIC_NEON_DATA_API_URL!,
      options: { global: { fetch: fetchWithToken(getAccessToken) } },
    })
  }
  return client
}
