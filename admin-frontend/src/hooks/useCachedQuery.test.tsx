import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import MockAdapter from 'axios-mock-adapter'

import { useCachedQuery } from './useCachedQuery'
import { cachedQuery, invalidateAll } from '../services/cache'
import api from '../services/api'
import { getCurrentAdmin, updateAdminName } from '../services/adminAuthService'
import { peekCache } from '../services/cache'
import { superAdmin } from '../test/utils'

beforeEach(() => invalidateAll())

describe('useCachedQuery', () => {
  it('ไม่มี cache → loading แล้วได้ข้อมูล', async () => {
    const fetcher = vi.fn(() => cachedQuery('k', async () => ['a'], 1000))
    const { result } = renderHook(() => useCachedQuery('k', fetcher))
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.data).toEqual(['a']))
    expect(result.current.loading).toBe(false)
  })

  it('มี cache อยู่แล้ว → แสดงทันที ไม่มี loading', async () => {
    await cachedQuery('k', async () => ['cached'], 1000)
    const { result } = renderHook(() => useCachedQuery('k', () => cachedQuery('k', async () => ['x'], 1000)))
    expect(result.current.loading).toBe(false)
    expect(result.current.data).toEqual(['cached'])
  })

  it('enabled = false → ไม่ยิง request', () => {
    const fetcher = vi.fn()
    const { result } = renderHook(() => useCachedQuery('k', fetcher, { enabled: false }))
    expect(fetcher).not.toHaveBeenCalled()
    expect(result.current.data).toBeNull()
  })

  it('error → ไม่ค้างที่ loading', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const { result } = renderHook(() => useCachedQuery('k', () => Promise.reject(new Error('500'))))
    await waitFor(() => expect(result.current.error).toBeInstanceOf(Error))
    expect(result.current.loading).toBe(false)
  })

  it('refresh({ force: true }) → ได้ข้อมูลใหม่', async () => {
    let n = 0
    const fetcher = (opts: { force?: boolean }) => cachedQuery('k', async () => ++n, 60_000, opts)
    const { result } = renderHook(() => useCachedQuery('k', fetcher))
    await waitFor(() => expect(result.current.data).toBe(1))
    await act(() => result.current.refresh({ force: true }))
    expect(result.current.data).toBe(2)
  })
})

describe('adminAuthService', () => {
  it('getCurrentAdmin cache 5 นาที, updateAdminName ล้าง cache', async () => {
    const mock = new MockAdapter(api)
    mock.onGet('/admin-auth/me').reply(200, { admin: superAdmin })
    mock.onPatch('/admin-auth/me', { name: 'ใหม่' }).reply(200, { admin: { ...superAdmin, name: 'ใหม่' } })

    await getCurrentAdmin()
    await getCurrentAdmin()
    expect(mock.history.get).toHaveLength(1)

    await expect(updateAdminName('ใหม่')).resolves.toMatchObject({ name: 'ใหม่' })
    expect(peekCache('current-admin')).toBeUndefined()
    mock.restore()
  })
})
