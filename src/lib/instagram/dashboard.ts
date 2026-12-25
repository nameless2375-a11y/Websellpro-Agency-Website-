/**
 * Read-side context for the founder dashboard pages: stored connection,
 * token state, last sync and configuration presence. Never returns secret
 * values, and treats a database failure as an explicit state rather than an
 * empty dashboard.
 */
import { latestSyncRun, type SyncRun } from './analytics'
import { instagramConfigStatus, type InstagramConfigStatus } from './config'
import {
  loadExpectedToken,
  resolveInstagramQuery,
  tokenStatus,
  type StoredInstagramToken,
  type TokenStatus,
} from './token-store'

export interface DashboardContext {
  databaseConfigured: boolean
  databaseError: boolean
  account: StoredInstagramToken | null
  token: TokenStatus | null
  lastSync: SyncRun | null
  config: InstagramConfigStatus
}

export async function loadDashboardContext(): Promise<DashboardContext> {
  const config = instagramConfigStatus()
  const query = resolveInstagramQuery()
  if (!query) {
    return { databaseConfigured: false, databaseError: false, account: null, token: null, lastSync: null, config }
  }

  try {
    // Identity-bound: a stored token for any other account reads as
    // "not connected" here, matching runtime token selection.
    const account = await loadExpectedToken(query)
    return {
      databaseConfigured: true,
      databaseError: false,
      account,
      token: account ? tokenStatus(account) : null,
      lastSync: account ? await latestSyncRun(query, account.accountId) : null,
      config,
    }
  } catch {
    return { databaseConfigured: true, databaseError: true, account: null, token: null, lastSync: null, config }
  }
}
