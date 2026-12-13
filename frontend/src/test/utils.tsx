/* eslint-disable react-refresh/only-export-components -- ไฟล์ช่วยเทสต์ ไม่ได้ใช้ Fast Refresh */
import type { ReactElement, ReactNode } from 'react'
import { configureStore } from '@reduxjs/toolkit'
import { Provider } from 'react-redux'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { act, render } from '@testing-library/react'

import userReducer from '../store/userSlice'
import bodyReducer from '../store/bodySlice'
import uiReducer from '../store/uiSlice'
import bodyTypeReducer from '../store/bodyTypeSlice'
import tryonReducer from '../store/tryonSlice'
import stylistLikesReducer from '../store/stylistLikesSlice'
import { setAuthChecked } from '../store/userSlice'
import { FavoritesProvider } from '../context/FavoritesContext'
import type { Product } from '../services/productService'
import type { User } from '../types/user'

export const testUser: User = { id: 'user-1', email: 'u@test.com', name: 'U', gender: 'FEMALE' }

/** store ใหม่ทุกเทสต์ — ไม่ใช้ singleton ของแอป */
export const makeStore = (user: User | null = null) => {
  const store = configureStore({
    reducer: {
      user: userReducer, body: bodyReducer, ui: uiReducer, bodyType: bodyTypeReducer, tryon: tryonReducer,
      stylistLikes: stylistLikesReducer,
    },
  })
  if (user) store.dispatch({ type: 'user/login', payload: user })
  return store
}

export const renderWithProviders = (
  ui: ReactElement,
  { user = null, route = '/' }: { user?: User | null; route?: string } = {},
) => {
  const store = makeStore(user)
  const Wrapper = ({ children }: { children: ReactNode }) => (
    <Provider store={store}>
      <MemoryRouter initialEntries={[route]}>{children}</MemoryRouter>
    </Provider>
  )
  return { store, ...render(ui, { wrapper: Wrapper }) }
}

/** แสดง path + state ปัจจุบัน — ใช้เช็คว่าไปหน้าไหน พร้อมข้อมูลอะไร */
function LocationProbe() {
  const { pathname, state } = useLocation()
  return <div data-testid="location">{JSON.stringify({ pathname, state })}</div>
}

/** ตำแหน่งปัจจุบันของ router ที่ renderPage สร้างไว้ */
export const currentLocation = (): { pathname: string; state: unknown } =>
  JSON.parse(document.querySelector('[data-testid="location"]')!.textContent!)

/** render ทั้งหน้า: store + router + รายการโปรด (เช็ค session เสร็จแล้ว) */
export const renderPage = (
  ui: ReactElement,
  {
    user = null,
    path = '/',
    route = path,
    state = null,
    setup,
  }: {
    user?: User | null
    /** route pattern เช่น /product/:id */
    path?: string
    route?: string
    state?: unknown
    /** เตรียม store ก่อน render */
    setup?: (store: ReturnType<typeof makeStore>) => void
  } = {},
) => {
  const store = makeStore(user)
  store.dispatch(setAuthChecked())
  setup?.(store)
  const view = render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[{ pathname: route, state }]}>
        <FavoritesProvider>
          <Routes>
            <Route path={path} element={ui} />
            <Route path="*" element={null} />
          </Routes>
          <LocationProbe />
        </FavoritesProvider>
      </MemoryRouter>
    </Provider>,
  )
  return { store, ...view }
}

/** ปล่อยให้ promise/timer เดินไป ms (ใช้คู่กับ vi.useFakeTimers) */
export const advance = (ms: number) =>
  act(async () => {
    const { vi } = await import('vitest')
    await vi.advanceTimersByTimeAsync(ms)
  })

/** ตัวตอบของ axios-mock-adapter: ครั้งแรกใช้ first ครั้งต่อไปใช้ rest */
export const firstThen = (first: [number, unknown?], rest: [number, unknown?]) => {
  let called = false
  return (): [number, unknown?] => {
    if (called) return rest
    called = true
    return first
  }
}

/** สินค้าตัวอย่าง — มีรูปด้านหน้า 1 รูป */
export const makeProduct = (id: string, over: Partial<Product> = {}): Product => ({
  id, brand_id: 'b1', shop_name: 'ร้าน A', name: `สินค้า ${id}`, slug: '', price: 100, category: 'top', gender: 'FEMALE',
  images: [{ id: `${id}-i`, sort_order: 0, image_url: `https://img.test/${id}.png`, view: 'FRONT' }],
  ...over,
})
