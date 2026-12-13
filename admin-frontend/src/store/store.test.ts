import { describe, it, expect, vi } from 'vitest'

import adminReducer, { loginAdmin, logoutAdmin, setAdminName, setAdminAuthChecked } from './adminSlice'
import { fetchPendingCounts } from './pendingRequestsSlice'
import * as appealService from '../services/SuperAdmin/appealService'
import * as transferService from '../services/SuperAdmin/ownerTransferService'
import * as reportService from '../services/SuperAdmin/aiReportService'
import * as alertService from '../services/SuperAdmin/alertService'
import { makeStore, superAdmin } from '../test/utils'

vi.mock('../services/SuperAdmin/appealService', () => ({ getAppeals: vi.fn() }))
vi.mock('../services/SuperAdmin/ownerTransferService', () => ({ getOwnerTransferRequests: vi.fn() }))
vi.mock('../services/SuperAdmin/aiReportService', () => ({ getAiReports: vi.fn() }))
vi.mock('../services/SuperAdmin/alertService', () => ({ getAlertSummary: vi.fn() }))

describe('adminSlice', () => {
  it('login / แก้ชื่อ / logout', () => {
    let state = adminReducer(undefined, loginAdmin(superAdmin))
    state = adminReducer(state, setAdminName('ชื่อใหม่'))
    expect(state.admin?.name).toBe('ชื่อใหม่')
    state = adminReducer(state, logoutAdmin())
    expect(state.admin).toBeNull()
  })

  it('แก้ชื่อตอนยังไม่ login → ไม่ error', () => {
    expect(adminReducer(undefined, setAdminName('x')).admin).toBeNull()
  })

  it('setAdminAuthChecked', () => {
    expect(adminReducer(undefined, setAdminAuthChecked()).authChecked).toBe(true)
  })
})

describe('fetchPendingCounts (badge ใน sidebar)', () => {
  it('นับคำขอ PENDING ของทุกคิว', async () => {
    vi.mocked(appealService.getAppeals).mockResolvedValue([{}, {}] as never)
    vi.mocked(transferService.getOwnerTransferRequests).mockResolvedValue([{}] as never)
    vi.mocked(reportService.getAiReports).mockResolvedValue([] as never)
    vi.mocked(alertService.getAlertSummary).mockResolvedValue({ new_total: 4 } as never)
    const store = makeStore(superAdmin)
    await store.dispatch(fetchPendingCounts())
    expect(store.getState().pendingRequests).toEqual({ pendingAppeals: 2, pendingTransfers: 1, pendingReports: 0, newAlerts: 4 })
    expect(appealService.getAppeals).toHaveBeenCalledWith('PENDING')
  })

  it('คิวไหนโหลดไม่ได้ → คงค่าเดิมของคิวนั้น ไม่กระทบคิวอื่น', async () => {
    const store = makeStore(superAdmin)
    vi.mocked(appealService.getAppeals).mockResolvedValue([{}, {}, {}] as never)
    vi.mocked(transferService.getOwnerTransferRequests).mockResolvedValue([{}] as never)
    vi.mocked(reportService.getAiReports).mockResolvedValue([{}] as never)
    vi.mocked(alertService.getAlertSummary).mockResolvedValue({ new_total: 2 } as never)
    await store.dispatch(fetchPendingCounts())

    vi.mocked(appealService.getAppeals).mockRejectedValue(new Error('500'))
    vi.mocked(transferService.getOwnerTransferRequests).mockResolvedValue([] as never)
    await store.dispatch(fetchPendingCounts())

    expect(store.getState().pendingRequests).toEqual({ pendingAppeals: 3, pendingTransfers: 0, pendingReports: 1, newAlerts: 2 })
  })
})
