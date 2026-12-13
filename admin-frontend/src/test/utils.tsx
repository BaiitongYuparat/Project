/* eslint-disable react-refresh/only-export-components -- ไฟล์ช่วยเทสต์ ไม่ได้ใช้ Fast Refresh */
import type { ReactElement, ReactNode } from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { render } from '@testing-library/react'

import adminReducer, { loginAdmin, setAdminAuthChecked } from '../store/adminSlice'
import { invalidateAll } from '../services/cache'
import pendingRequestsReducer from '../store/pendingRequestsSlice'
import type { Admin } from '../types/admin'

export const superAdmin: Admin = { id: 'a-super', email: 's@x.com', name: 'Super', role: 'SUPER_ADMIN', brandMemberships: [] }
export const shopAdmin: Admin = {
  id: 'a-shop', email: 'o@x.com', name: 'Owner', role: 'SHOP_ADMIN',
  brandMemberships: [{ brandId: 'b1', brandName: 'Shop A', brandStatus: 'APPROVED', role: 'OWNER', slug: 'shop-a' }],
}

export const makeStore = (admin: Admin | null = null, authChecked = true) => {
  const store = configureStore({ reducer: { admin: adminReducer, pendingRequests: pendingRequestsReducer } })
  if (admin) store.dispatch(loginAdmin(admin))
  if (authChecked) store.dispatch(setAdminAuthChecked())
  return store
}

/** แสดง path ปัจจุบัน — ใช้เช็คว่า redirect ไปไหน */
export function LocationProbe() {
  const location = useLocation()
  return <div data-testid="location">{location.pathname}</div>
}

export const renderWithProviders = (
  ui: ReactElement,
  { admin = null, authChecked = true, route = '/' }: { admin?: Admin | null; authChecked?: boolean; route?: string } = {},
) => {
  const store = makeStore(admin, authChecked)
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>
        {children}
        <Routes>
          <Route path="*" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  )
  return { store, ...render(ui, { wrapper: Wrapper }) }
}

/** แสดงหน้าที่อ่าน param จาก URL (เช่น :slug) — cache ฝั่ง client ถูกล้างให้ก่อนทุกครั้ง */
export const renderPage = (
  ui: ReactElement,
  { admin = superAdmin, path = '/', route = path }: { admin?: Admin | null; path?: string; route?: string } = {},
) => {
  invalidateAll()
  return renderWithProviders(
    <Routes>
      <Route path={path} element={ui} />
      <Route path="*" element={null} />
    </Routes>,
    { admin, route },
  )
}

/** ค่าใน FormData ที่ส่งไปกับ request — แปลง JSON ให้ถ้าแปลงได้ */
export const formOf = (request: { data?: unknown }) => {
  const form = request.data as FormData
  return {
    raw: form,
    text: (key: string) => form.get(key),
    json: (key: string) => JSON.parse(String(form.get(key))),
  }
}
