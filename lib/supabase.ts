"use client"
import { createClient } from "@supabase/supabase-js"

// ---------------------------------------------------------------------------
// Shared DB row types — import these in every page so casts are consistent
// ---------------------------------------------------------------------------
export interface LeadRow {
  id: string
  lead_id: string | null
  company_name: string
  contact_name: string | null
  email: string | null
  phone: string | null
  industry: string | null
  location: string | null
  company_size: string | null
  revenue_range: string | null
  capital_need: string | null
  status: string | null
  created_date: string | null
  last_updated: string | null
}

export interface UserProfileRow {
  id: string
  email: string
  name: string | null
  company: string | null
  credits: number
  role: string          // 'client' | 'admin'
  status: string        // 'active' | 'suspended'
  created_at: string | null
}

export interface DownloadHistoryRow {
  id: string
  user_id: string
  lead_id: string
  downloaded_at: string | null
}

export interface CreditTransactionRow {
  id: string
  user_id: string
  amount: number
  type: string
  description: string | null
  created_at: string | null
}

// ---------------------------------------------------------------------------
// Supabase singleton
// ---------------------------------------------------------------------------
const supabaseUrl  = process.env.NEXT_PUBLIC_SUPABASE_URL  || ""
const supabaseKey  = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || ""

let instance: ReturnType<typeof createClient> | null = null

export function getSupabase() {
  if (!instance) {
    instance = createClient(supabaseUrl, supabaseKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true
      }
    })
  }
  return instance
}
