import { describe, it, expect, vi } from 'vitest'
import { screen, fireEvent, waitFor, renderHook } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { Provider } from 'react-redux'
import { Routes, Route } from 'react-router-dom'

import BodyForm from './BodyForm'
import ProductCard from './shop/ProductCard'
import LoginModal from './LoginModal'
import { useRequireAuth } from '../hooks/useRequireAuth'
import * as authService from '../services/authService'
import { pickRecommendedProducts } from './shop/detail/recommendation'
import { hasSizeChartData, toNumber } from './shop/detail/sizeChart'
import { categoryLabel, genderLabel, viewLabel, pieceLabel } from './shop/detail/labels'
import type { Product } from '../services/productService'
import { makeStore, renderWithProviders, testUser } from '../test/utils'

// GoogleLogin ของจริงโหลดสคริปต์จาก Google — แทนด้วยปุ่มที่ส่ง credential ปลอม
vi.mock('@react-oauth/google', () => ({
  GoogleLogin: ({ onSuccess }: { onSuccess: (r: { credential: string }) => void }) => (
    <button onClick={() => onSuccess({ credential: 'google-id-token' })}>Google</button>
  ),
}))
vi.mock('../services/authService', () => ({ loginWithGoogle: vi.fn() }))

const product = (over: Partial<Product> = {}): Product => ({
  id: 'p1', brand_id: 'b1', shop_name: 'S', name: 'เสื้อยืด', slug: '', price: 1290, category: 'top', images: [], ...over,
})

describe('BodyForm — validation', () => {
  it('ไม่กรอกส่วนสูง/น้ำหนัก → แสดง error และไม่ submit', async () => {
    const onSubmit = vi.fn()
    renderWithProviders(<BodyForm onSubmit={onSubmit} />)
    await userEvent.click(screen.getByRole('button', { name: 'บันทึกข้อมูล' }))
    expect(await screen.findByText('กรุณากรอกส่วนสูง')).toBeInTheDocument()
    expect(screen.getByText('กรุณากรอกน้ำหนัก')).toBeInTheDocument()
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('น้ำหนักทศนิยม 2 ตำแหน่ง → เบราว์เซอร์บล็อกการส่ง (step=0.1)', async () => {
    const onSubmit = vi.fn()
    renderWithProviders(<BodyForm onSubmit={onSubmit} />)
    const weight = screen.getByLabelText('น้ำหนัก') as HTMLInputElement
    fireEvent.change(weight, { target: { value: '55.25' } })
    expect(weight.validity.stepMismatch).toBe(true)
    await userEvent.click(screen.getByRole('button', { name: 'บันทึกข้อมูล' }))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('ส่วนสูงเกิน 300 → error', async () => {
    renderWithProviders(<BodyForm onSubmit={vi.fn()} />)
    await userEvent.type(screen.getByLabelText('ส่วนสูง'), '400')
    await userEvent.type(screen.getByLabelText('น้ำหนัก'), '55')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึกข้อมูล' }))
    expect(await screen.findByText('ส่วนสูงไม่ถูกต้อง')).toBeInTheDocument()
  })

  it('กรอกครบทุกช่อง → ส่งค่าเป็นตัวเลข', async () => {
    const onSubmit = vi.fn()
    renderWithProviders(<BodyForm onSubmit={onSubmit} />)
    await userEvent.type(screen.getByLabelText('ส่วนสูง'), '165')
    fireEvent.change(screen.getByLabelText('น้ำหนัก'), { target: { value: '55.5' } })
    await userEvent.type(screen.getByLabelText('รอบอก'), '34')
    await userEvent.type(screen.getByLabelText('รอบเอว'), '26')
    await userEvent.type(screen.getByLabelText('รอบสะโพก'), '36')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึกข้อมูล' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalled())
    expect(onSubmit.mock.calls[0][0]).toEqual({ height: 165, weight: 55.5, chest: 34, waist: 26, hips: 36 })
  })

  // ช่องรอบอก/รอบเอว/รอบสะโพกไม่บังคับ — เว้นว่างต้องส่งได้และได้ค่า null
  it('เว้นช่องที่ไม่บังคับ (รอบสะโพก) ว่าง → ควรส่งได้ และได้ hips = null', async () => {
    const onSubmit = vi.fn()
    renderWithProviders(<BodyForm onSubmit={onSubmit} />)
    await userEvent.type(screen.getByLabelText('ส่วนสูง'), '165')
    await userEvent.type(screen.getByLabelText('น้ำหนัก'), '55')
    await userEvent.type(screen.getByLabelText('รอบอก'), '34')
    await userEvent.type(screen.getByLabelText('รอบเอว'), '26')
    await userEvent.click(screen.getByRole('button', { name: 'บันทึกข้อมูล' }))
    await waitFor(() => expect(onSubmit).toHaveBeenCalled(), { timeout: 500 })
    expect(onSubmit.mock.calls[0][0].hips).toBeNull()
  })

  it('โหลดค่าเดิมมาแสดง + ปุ่มขึ้น "กำลังบันทึก" ตอน loading', () => {
    renderWithProviders(<BodyForm onSubmit={vi.fn()} isLoading initialData={{ height: 170, weight: 60, chest: 36, waist: null, hips: null }} />)
    expect(screen.getByLabelText('ส่วนสูง')).toHaveValue(170)
    expect(screen.getByRole('button', { name: 'กำลังบันทึก' })).toBeDisabled()
  })
})

describe('ProductCard', () => {
  const renderCard = (p = product(), isFavorite = false) => {
    const onToggleFavorite = vi.fn()
    const onTryOn = vi.fn()
    renderWithProviders(
      <Routes>
        <Route path="/" element={<ProductCard product={p} isFavorite={isFavorite} onToggleFavorite={onToggleFavorite} onTryOn={onTryOn} />} />
        <Route path="/product/:id" element={<p>หน้ารายละเอียด</p>} />
      </Routes>,
    )
    return { onToggleFavorite, onTryOn }
  }

  it('แสดงราคาแบบไทย และ "ไม่ระบุราคา" ถ้าไม่มีราคา', () => {
    renderCard()
    expect(screen.getByText('฿1,290')).toBeInTheDocument()
  })

  it('ไม่มีราคา', () => {
    renderCard(product({ price: null as never }))
    expect(screen.getByText('ไม่ระบุราคา')).toBeInTheDocument()
  })

  it('ไม่มีรูป → แสดงชื่อหมวดภาษาไทย', () => {
    renderCard()
    expect(screen.getByText('เสื้อ')).toBeInTheDocument()
  })

  it('กดหัวใจ/ลองใส่ → ไม่เปลี่ยนหน้า', async () => {
    const { onToggleFavorite, onTryOn } = renderCard()
    await userEvent.click(screen.getByLabelText('เพิ่มหรือลบรายการโปรด'))
    await userEvent.click(screen.getByRole('button', { name: 'ลองใส่' }))
    expect(onToggleFavorite).toHaveBeenCalledWith('p1')
    expect(onTryOn).toHaveBeenCalled()
    expect(screen.queryByText('หน้ารายละเอียด')).not.toBeInTheDocument()
  })

  it('กดการ์ด → ไปหน้ารายละเอียดสินค้า', async () => {
    renderCard()
    await userEvent.click(screen.getByText('เสื้อยืด'))
    expect(screen.getByText('หน้ารายละเอียด')).toBeInTheDocument()
  })

  it('หัวใจเต็มเมื่อเป็นรายการโปรด', () => {
    renderCard(product(), true)
    expect(screen.getByLabelText('เพิ่มหรือลบรายการโปรด')).toHaveTextContent('♥')
  })
})

describe('LoginModal', () => {
  const login = vi.mocked(authService.loginWithGoogle)

  it('login สำเร็จ → เก็บ user ใน store และเรียก onLoginSuccess', async () => {
    login.mockResolvedValue({ user: testUser })
    const onLoginSuccess = vi.fn()
    const { store } = renderWithProviders(<LoginModal onLoginSuccess={onLoginSuccess} />)
    await userEvent.click(screen.getByRole('button', { name: 'Google' }))
    await waitFor(() => expect(onLoginSuccess).toHaveBeenCalledWith(testUser))
    expect(login).toHaveBeenCalledWith('google-id-token')
    expect(store.getState().user.user).toEqual(testUser)
  })

  it('บัญชีถูกระงับ → ปิด login และเปิด modal ยื่นคำร้อง พร้อมสถานะคำร้องล่าสุด', async () => {
    login.mockRejectedValue({ response: { data: { code: 'USER_SUSPENDED', appeal: { id: 'ap1', status: 'PENDING' } } } })
    const { store } = renderWithProviders(<LoginModal onLoginSuccess={vi.fn()} />)
    await userEvent.click(screen.getByRole('button', { name: 'Google' }))
    await waitFor(() => expect(store.getState().ui.isSuspendedOpen).toBe(true))
    expect(store.getState().ui.isLoginOpen).toBe(false)
    expect(store.getState().ui.latestAppeal).toEqual({ id: 'ap1', status: 'PENDING' })
    expect(store.getState().user.user).toBeNull()
  })

  it('กดพื้นหลังหรือปุ่ม × → ปิด modal', () => {
    const { store } = renderWithProviders(<LoginModal onLoginSuccess={vi.fn()} />)
    store.dispatch({ type: 'ui/openLogin' })
    fireEvent.click(screen.getByLabelText('ปิดหน้าต่าง'))
    expect(store.getState().ui.isLoginOpen).toBe(false)
  })
})

describe('useRequireAuth', () => {
  const setup = (user: typeof testUser | null) => {
    const store = makeStore(user)
    const wrapper = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>
    return { store, ...renderHook(() => useRequireAuth(), { wrapper }) }
  }

  it('ยังไม่ login → เปิด LoginModal และไม่ทำ action', () => {
    const { store, result } = setup(null)
    const action = vi.fn()
    expect(result.current(action)).toBe(false)
    expect(action).not.toHaveBeenCalled()
    expect(store.getState().ui.isLoginOpen).toBe(true)
  })

  it('login แล้ว → ทำ action', () => {
    const { result } = setup(testUser)
    const action = vi.fn()
    expect(result.current(action)).toBe(true)
    expect(action).toHaveBeenCalled()
  })
})

describe('helper หน้ารายละเอียดสินค้า', () => {
  const all = [
    product({ id: 'cur', brand_id: 'b1' }),
    product({ id: 'same-brand', brand_id: 'b1', category: 'dress' }),
    product({ id: 'same-cat', brand_id: 'b2', category: 'accessory' }),
    product({ id: 'other', brand_id: 'b3', category: 'bottom' }),
  ]

  it('แนะนำ: ร้านเดียวกัน → หมวดเดียวกัน (accessory = accessories) → อื่น ๆ ไม่ซ้ำและไม่รวมตัวเอง', () => {
    const picked = pickRecommendedProducts({ all, currentId: 'cur', brandId: 'b1', category: 'accessories' })
    expect(picked.map((p) => p.id)).toEqual(['same-brand', 'same-cat', 'other'])
  })

  it('จำกัดจำนวนด้วย limit', () => {
    expect(pickRecommendedProducts({ all, currentId: 'x', limit: 2 })).toHaveLength(2)
  })

  it('ตารางไซส์: ค่า Decimal ที่มาเป็น string ใช้ได้, แถวว่างทั้งหมด = ไม่มีข้อมูล', () => {
    expect(toNumber('36.5')).toBe(36.5)
    expect(toNumber('abc')).toBeNull()
    expect(hasSizeChartData([{ id: '1', size: 'M', chest: '36' as never }])).toBe(true)
    expect(hasSizeChartData([{ id: '1', size: 'M' }])).toBe(false)
    expect(hasSizeChartData([])).toBe(false)
  })

  it('label ภาษาไทย', () => {
    expect(categoryLabel('TOP')).toBe('เสื้อ')
    expect(categoryLabel('unknown')).toBe('unknown')
    expect(genderLabel(null)).toBe('Unisex')
    expect(genderLabel('FEMALE')).toBe('หญิง')
    expect(viewLabel('BACK')).toBe('ด้านหลัง')
    expect(viewLabel(undefined)).toBeNull()
    expect(pieceLabel('SET')).toBe('ทั้งชุด')
  })
})
