import { describe, it, expect, vi, beforeEach } from 'vitest'
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { Provider } from 'react-redux'

import { FavoritesProvider } from './FavoritesContext'
import { useFavorites } from './useFavorites'
import * as favoriteService from '../services/favoriteService'
import { makeStore, testUser } from '../test/utils'

vi.mock('../services/favoriteService', () => ({
  addFavorite: vi.fn(),
  removeFavorite: vi.fn(),
  getFavoriteIds: vi.fn(),
  getFavoriteProducts: vi.fn(),
}))

const svc = vi.mocked(favoriteService)

const setup = (user = testUser as typeof testUser | null) => {
  const store = makeStore(user)
  const wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <FavoritesProvider>{children}</FavoritesProvider>
    </Provider>
  )
  return { store, ...renderHook(() => useFavorites(), { wrapper }) }
}

beforeEach(() => {
  svc.addFavorite.mockResolvedValue()
  svc.removeFavorite.mockResolvedValue()
  svc.getFavoriteIds.mockResolvedValue([])
})

describe('FavoritesProvider', () => {
  it('useFavorites นอก Provider → throw', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => renderHook(() => useFavorites())).toThrow(/FavoritesProvider/)
  })

  it('guest: เก็บใน localStorage ไม่เรียก API', () => {
    const { result } = setup(null)
    act(() => result.current.toggleFavorite('p1'))
    expect(result.current.isFavorite('p1')).toBe(true)
    expect(JSON.parse(localStorage.getItem('vto:favorites')!)).toEqual(['p1'])
    expect(svc.addFavorite).not.toHaveBeenCalled()
  })

  it('login แล้ว: merge รายการของ guest เข้าบัญชีแล้วล้าง localStorage', async () => {
    localStorage.setItem('vto:favorites', JSON.stringify(['g1', 'g2']))
    svc.getFavoriteIds.mockResolvedValue(['g1', 'g2', 's1'])
    const { result } = setup()
    await waitFor(() => expect(result.current.favorites).toEqual(['g1', 'g2', 's1']))
    expect(svc.addFavorite).toHaveBeenCalledWith('g1')
    expect(svc.addFavorite).toHaveBeenCalledWith('g2')
    expect(localStorage.getItem('vto:favorites')).toBeNull()
  })

  it('merge ไม่ล้มทั้ง flow ถ้าบางรายการเพิ่มไม่ได้', async () => {
    localStorage.setItem('vto:favorites', JSON.stringify(['gone']))
    svc.addFavorite.mockRejectedValue(new Error('404'))
    svc.getFavoriteIds.mockResolvedValue(['s1'])
    const { result } = setup()
    await waitFor(() => expect(result.current.favorites).toEqual(['s1']))
  })

  it('login แล้ว: กดหัวใจ → อัปเดตทันที (optimistic) และเรียก API', async () => {
    const { result } = setup()
    await waitFor(() => expect(svc.getFavoriteIds).toHaveBeenCalled())
    act(() => result.current.toggleFavorite('p1'))
    expect(result.current.isFavorite('p1')).toBe(true)
    expect(svc.addFavorite).toHaveBeenCalledWith('p1')
  })

  it('API ล้มเหลว → ย้อนสถานะกลับ', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    svc.getFavoriteIds.mockResolvedValue(['p1'])
    svc.removeFavorite.mockRejectedValue(new Error('500'))
    const { result } = setup()
    await waitFor(() => expect(result.current.isFavorite('p1')).toBe(true))
    act(() => result.current.toggleFavorite('p1'))
    expect(result.current.isFavorite('p1')).toBe(false)
    await waitFor(() => expect(result.current.isFavorite('p1')).toBe(true))
  })

  it('localStorage เสีย → เริ่มจากรายการว่าง', () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    localStorage.setItem('vto:favorites', '{not json')
    const { result } = setup(null)
    expect(result.current.favorites).toEqual([])
  })
})
