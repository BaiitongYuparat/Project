import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

import AdminLoginPage from './AdminLoginPage'
import * as adminAuthService from '../../services/adminAuthService'
import { renderWithProviders, shopAdmin, superAdmin } from '../../test/utils'

vi.mock('@react-oauth/google', () => ({
  GoogleLogin: ({ onSuccess }: { onSuccess: (r: { credential: string }) => void }) => (
    <button onClick={() => onSuccess({ credential: 'google-id-token' })}>Google</button>
  ),
}))
vi.mock('../../services/adminAuthService', () => ({ loginAdminWithGoogle: vi.fn() }))

const login = vi.mocked(adminAuthService.loginAdminWithGoogle)
const clickGoogle = () => userEvent.click(screen.getByRole('button', { name: 'Google' }))
const location = () => screen.getByTestId('location').textContent

describe('AdminLoginPage', () => {
  it('Super Admin → ไป /superadmin', async () => {
    login.mockResolvedValue({ admin: superAdmin })
    const { store } = renderWithProviders(<AdminLoginPage />, { route: '/login' })
    await clickGoogle()
    await waitFor(() => expect(location()).toBe('/superadmin'))
    expect(store.getState().admin.admin).toEqual(superAdmin)
    expect(login).toHaveBeenCalledWith('google-id-token')
  })

  it('เจ้าของร้าน → ไปแดชบอร์ดของร้านแรกที่อนุมัติแล้ว', async () => {
    login.mockResolvedValue({
      admin: {
        ...shopAdmin,
        brandMemberships: [
          { brandId: 'b0', brandName: 'รออนุมัติ', brandStatus: 'PENDING', role: 'OWNER', slug: 'pending-shop' },
          ...shopAdmin.brandMemberships,
        ],
      },
    })
    renderWithProviders(<AdminLoginPage />, { route: '/login' })
    await clickGoogle()
    await waitFor(() => expect(location()).toBe('/shopadmin/shop-a'))
  })

  it('ยังไม่มีร้านที่อนุมัติ → แจ้งเตือน ไม่เปลี่ยนหน้า', async () => {
    login.mockResolvedValue({ admin: { ...shopAdmin, brandMemberships: [] } })
    renderWithProviders(<AdminLoginPage />, { route: '/login' })
    await clickGoogle()
    expect(await screen.findByRole('alert')).toHaveTextContent('ยังไม่มีร้านที่ได้รับอนุมัติ')
    expect(location()).toBe('/login')
  })

  it('ไม่พบบัญชีผู้ดูแล → แสดงข้อความอธิบาย', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    login.mockRejectedValue({ response: { data: { code: 'ADMIN_NOT_FOUND' } } })
    renderWithProviders(<AdminLoginPage />, { route: '/login' })
    await clickGoogle()
    expect(await screen.findByRole('alert')).toHaveTextContent('ไม่พบบัญชีผู้ดูแลนี้ในระบบ')
  })

  it('บัญชีถูกระงับ → popup แจ้งเตือน', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    login.mockRejectedValue({ response: { data: { code: 'ADMIN_SUSPENDED' } } })
    renderWithProviders(<AdminLoginPage />, { route: '/login' })
    await clickGoogle()
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('บัญชีผู้ดูแลของคุณถูกระงับ')
  })

  it('error อื่น ๆ → ใช้ข้อความจาก backend', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    login.mockRejectedValue({ response: { data: { message: 'Account is not active' } } })
    renderWithProviders(<AdminLoginPage />, { route: '/login' })
    await clickGoogle()
    expect(await screen.findByRole('alert')).toHaveTextContent('Account is not active')
  })
})
