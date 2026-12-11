import { describe, it, expect, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import { Route, Routes } from 'react-router-dom'

import ProtectedAdminRoute from './ProtectedAdminRoute'
import ShopAdminGuard from '../components/ShopAdminGuard'
import * as brandService from '../services/ShopAdmin/brandService'
import { renderWithProviders, shopAdmin, superAdmin } from '../test/utils'

vi.mock('../services/ShopAdmin/brandService', () => ({ checkBrandAccess: vi.fn() }))
const checkBrandAccess = vi.mocked(brandService.checkBrandAccess)

const routes = (
  <Routes>
    <Route path="/admin/login" element={<p>หน้า login</p>} />
    <Route element={<ProtectedAdminRoute allowedRoles={['SUPER_ADMIN']} />}>
      <Route path="/superadmin" element={<p>หน้า Super Admin</p>} />
    </Route>
    <Route element={<ProtectedAdminRoute requireShopAccess />}>
      <Route path="/shopadmin/:slug" element={<ShopAdminGuard />}>
        <Route index element={<p>หน้าร้าน</p>} />
      </Route>
    </Route>
  </Routes>
)

describe('ProtectedAdminRoute — Super Admin', () => {
  it('ยังเช็ค session ไม่เสร็จ → แสดงกำลังโหลด', () => {
    renderWithProviders(routes, { route: '/superadmin', authChecked: false })
    expect(screen.getByRole('status')).toHaveTextContent('กำลังโหลด')
  })

  it('ไม่ได้ login → ไปหน้า login', () => {
    renderWithProviders(routes, { route: '/superadmin' })
    expect(screen.getByText('หน้า login')).toBeInTheDocument()
  })

  it('SHOP_ADMIN เข้าหน้า Super Admin ไม่ได้', () => {
    renderWithProviders(routes, { route: '/superadmin', admin: shopAdmin })
    expect(screen.getByText('หน้า login')).toBeInTheDocument()
  })

  it('SUPER_ADMIN เข้าได้', () => {
    renderWithProviders(routes, { route: '/superadmin', admin: superAdmin })
    expect(screen.getByText('หน้า Super Admin')).toBeInTheDocument()
  })
})

describe('ProtectedAdminRoute — หน้าร้าน (ตรวจสิทธิ์กับ backend)', () => {
  it('สมาชิกร้าน → ตรวจกับ backend แล้วเข้าได้', async () => {
    checkBrandAccess.mockResolvedValue({ authorized: true, role: 'ADMIN' } as never)
    renderWithProviders(routes, { route: '/shopadmin/shop-a', admin: shopAdmin })
    expect(screen.getByRole('status')).toHaveTextContent('กำลังตรวจสอบสิทธิ์')
    expect(await screen.findByText('หน้าร้าน')).toBeInTheDocument()
    expect(checkBrandAccess).toHaveBeenCalledWith('shop-a')
  })

  it('backend ปฏิเสธ (เช่น 403) → ไปหน้า login', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    checkBrandAccess.mockRejectedValue(new Error('403'))
    renderWithProviders(routes, { route: '/shopadmin/other-shop', admin: shopAdmin })
    expect(await screen.findByText('หน้า login')).toBeInTheDocument()
  })

  it('role ที่ได้ไม่ใช่ OWNER/ADMIN → ไม่ให้เข้า', async () => {
    checkBrandAccess.mockResolvedValue({ authorized: true, role: 'VIEWER' } as never)
    renderWithProviders(routes, { route: '/shopadmin/shop-a', admin: shopAdmin })
    expect(await screen.findByText('หน้า login')).toBeInTheDocument()
  })

  it('Super Admin เข้าหน้าร้านไม่ได้ และไม่เรียก backend', () => {
    renderWithProviders(routes, { route: '/shopadmin/shop-a', admin: superAdmin })
    expect(screen.getByText('หน้า login')).toBeInTheDocument()
    expect(checkBrandAccess).not.toHaveBeenCalled()
  })

  it('ร้านถูกระงับ → แสดง popup แจ้งร้านถูกระงับแทนหน้าร้าน', async () => {
    checkBrandAccess.mockResolvedValue({ authorized: true, role: 'OWNER' } as never)
    const suspended = {
      ...shopAdmin,
      brandMemberships: [{ ...shopAdmin.brandMemberships[0], brandStatus: 'REJECTED' }],
    }
    renderWithProviders(routes, { route: '/shopadmin/shop-a', admin: suspended })
    await waitFor(() => expect(screen.getByRole('alertdialog')).toBeInTheDocument())
    expect(screen.queryByText('หน้าร้าน')).not.toBeInTheDocument()
  })
})
